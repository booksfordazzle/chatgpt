-- First-party paid campaign counts. No changes to existing leads or creators.
begin;
create table public.paid_campaign_receipts(
 campaign text not null default 'skin_profile_test_001' check(campaign='skin_profile_test_001'),
 stage text not null check(stage in ('landing_visit','quiz_start','quiz_complete','email_registration','early_access_signup','withdrawn')),
 session_key text not null check(session_key ~ '^[a-f0-9]{64}$'),
 lead_key text check(lead_key ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 primary key(campaign,stage,session_key),unique(campaign,stage,lead_key),
 check((stage in ('email_registration','early_access_signup'))=(lead_key is not null))
);
create index paid_campaign_receipts_expiry on public.paid_campaign_receipts(created_at);
create table public.paid_campaign_daily(
 day date not null,campaign text not null check(campaign='skin_profile_test_001'),
 stage text not null check(stage in ('landing_visit','quiz_start','quiz_complete','email_registration','early_access_signup')),
 total bigint not null check(total>=0),primary key(day,campaign,stage)
);
alter table public.paid_campaign_receipts enable row level security;
alter table public.paid_campaign_daily enable row level security;
revoke all on public.paid_campaign_receipts,public.paid_campaign_daily from public,anon,authenticated;
grant all on public.paid_campaign_receipts,public.paid_campaign_daily to service_role;
comment on table public.paid_campaign_receipts is '90-day server-only keyed dedupe receipts. Pseudonymous personal data: no raw email, session ID, answer, result, URL, IP or user-agent. Analytics consent required.';
comment on table public.paid_campaign_daily is 'Aggregate UTC event-day counts for the allowlisted campaign and creative. These are consented observed stages, not all visitors or a closed cohort.';
create function public.paid_campaign_record(p_stage text,p_session_key text,p_lead_key text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare inserted_count integer;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_session_key,0));
 if exists(select 1 from public.paid_campaign_receipts where campaign='skin_profile_test_001' and stage='withdrawn' and session_key=p_session_key)then return jsonb_build_object('ok',true,'inserted',false);end if;
 insert into public.paid_campaign_receipts(stage,session_key,lead_key)values(p_stage,p_session_key,p_lead_key)on conflict do nothing;
 get diagnostics inserted_count=row_count;
 if inserted_count=1 then
  insert into public.paid_campaign_daily(day,campaign,stage,total)values((now() at time zone 'UTC')::date,'skin_profile_test_001',p_stage,1)
  on conflict(day,campaign,stage)do update set total=public.paid_campaign_daily.total+1;
 end if;
 -- Opportunistic cleanup supplements the project's daily retention job.
 delete from public.paid_campaign_receipts where created_at<now()-interval '90 days' or (stage='withdrawn' and created_at<now()-interval '30 minutes');
 delete from public.paid_campaign_daily where day<(now() at time zone 'UTC')::date-365;
 return jsonb_build_object('ok',true,'inserted',inserted_count=1);
end$$;
create function public.paid_campaign_revoke(p_session_key text)returns void language plpgsql security invoker set search_path='' as $$begin
 perform pg_advisory_xact_lock(hashtextextended(p_session_key,0));
 insert into public.paid_campaign_receipts(stage,session_key)values('withdrawn',p_session_key)on conflict do nothing;
end$$;
revoke all on function public.paid_campaign_revoke(text)from public,anon,authenticated;
grant execute on function public.paid_campaign_revoke(text)to service_role;
create function public.paid_campaign_report(p_from date,p_to date)returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(stage,total),'{}'::jsonb)from(select stage,sum(total)total from public.paid_campaign_daily where campaign='skin_profile_test_001' and day>=p_from and day<=p_to group by stage)totals;
$$;
revoke all on function public.paid_campaign_record(text,text,text),public.paid_campaign_report(date,date)from public,anon,authenticated;
grant execute on function public.paid_campaign_record(text,text,text),public.paid_campaign_report(date,date)to service_role;
create function public.paid_campaign_retention_cleanup()returns void language plpgsql security invoker set search_path='' as $$begin
 delete from public.paid_campaign_receipts where created_at<now()-interval '90 days' or (stage='withdrawn' and created_at<now()-interval '30 minutes');
 delete from public.paid_campaign_daily where day<(now() at time zone 'UTC')::date-365;
end$$;
revoke all on function public.paid_campaign_retention_cleanup()from public,anon,authenticated;
grant execute on function public.paid_campaign_retention_cleanup()to service_role;
-- Reuse the project's existing Cron facility when present. No extension is installed.
do $$begin if exists(select 1 from pg_extension where extname='pg_cron')then
 perform cron.schedule('primal-paid-campaign-retention','23 3 * * *','select public.paid_campaign_retention_cleanup();');
end if;end$$;
commit;
