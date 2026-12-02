-- Additive, isolated creator infrastructure. Never moves or rewrites legacy leads.
begin;
create sequence public.creator_code_sequence;
create function public.next_creator_code() returns text language plpgsql set search_path='' as $$declare n text;begin n=nextval('public.creator_code_sequence')::text;return 'pc'||case when length(n)<3 then lpad(n,3,'0') else n end;end$$;
revoke all on function public.next_creator_code() from public,anon;
grant execute on function public.next_creator_code() to authenticated,service_role;
create table public.creator_admins(
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','manager','viewer')),
 enabled boolean not null default true
);
create table public.creators(
 id uuid primary key default gen_random_uuid(),
 code text not null unique default public.next_creator_code() check(code ~ '^pc[0-9]{3,10}$'),
 name text not null check(length(name) between 1 and 120),
 instagram text not null default '' check(length(instagram)<=80),
 email text not null default '' check(length(email)<=254),
 platform text not null default 'instagram' check(platform in ('instagram','tiktok','youtube','facebook','other')),
 city text not null default '' check(length(city)<=100),
 status text not null default 'prospect' check(status in ('prospect','contacted','interested','active','inactive')),
 notes text not null default '' check(length(notes)<=4000),
 commission_bps integer check(commission_bps between 0 and 10000),
 discount_code text check(length(discount_code)<=40),
 discount_percent integer check(discount_percent between 0 and 100),
 affiliate_enabled boolean not null default false check(affiliate_enabled=false),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table public.creator_links(
 id uuid primary key default gen_random_uuid(),creator_id uuid not null references public.creators(id),
 placement text not null check(placement ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
 campaign text not null default 'prelaunch' check(campaign ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
 platform text not null check(platform in ('instagram','tiktok','youtube','facebook','other')),
 content text not null check(content ~ '^[a-z0-9][a-z0-9_-]{0,95}$'),
 destination text not null default 'quiz' check(destination in ('quiz','home','tallow','mastic')),
 enabled boolean not null default true,created_at timestamptz not null default now(),
 unique(creator_id,placement)
);
create function public.creator_default_link() returns trigger language plpgsql set search_path='' as $$begin
 insert into public.creator_links(creator_id,placement,platform,content,destination)values(new.id,'default',new.platform,new.code||'_default','quiz');return new;
end$$;
create trigger create_default_creator_link after insert on public.creators for each row execute function public.creator_default_link();
create function public.creator_immutable_link() returns trigger language plpgsql set search_path='' as $$begin
 if new.id<>old.id or new.creator_id<>old.creator_id or new.placement<>old.placement or new.created_at<>old.created_at then raise exception 'Immutable link identity';end if;return new;
end$$;
create trigger immutable_creator_link before update on public.creator_links for each row execute function public.creator_immutable_link();
create table public.creator_redirect_daily(
 day date not null default current_date,link_id uuid not null references public.creator_links(id),
 campaign text not null,preview boolean not null,total bigint not null default 0,
 primary key(day,link_id,campaign,preview)
);
create table public.creator_events(
 id bigint generated always as identity primary key,
 name text not null check(name in ('creator_landing','quiz_start','quiz_complete','generate_lead','survey_complete','early_access_signup')),
 event_key text not null check(event_key ~ '^[a-f0-9]{64}$'),
 session_id uuid not null,
 first_link_id uuid references public.creator_links(id),last_link_id uuid not null references public.creator_links(id),
 first_campaign text,last_campaign text not null,
 first_touch_at timestamptz,last_touch_at timestamptz not null,
 form_id text not null default '' check(form_id in ('','waitlist','result_email')),
 occurred_at timestamptz not null default now(),
 unique(name,event_key)
);
create index creator_events_date on public.creator_events(occurred_at);
create index creator_events_last_date on public.creator_events(last_link_id,occurred_at);
create index creator_events_first_date on public.creator_events(first_link_id,occurred_at);
create table public.creator_lead_attribution(
 lead_key text primary key check(lead_key ~ '^[a-f0-9]{64}$'),
 first_link_id uuid references public.creator_links(id),last_link_id uuid not null references public.creator_links(id),
 first_touch_at timestamptz,last_touch_at timestamptz not null,created_at timestamptz not null default now()
);
create table public.creator_admin_audit(
 id bigint generated always as identity primary key,actor uuid not null references auth.users(id),
 action text not null,target uuid,occurred_at timestamptz not null default now()
);
create function public.creator_immutable_identity() returns trigger language plpgsql set search_path='' as $$begin
 if new.id<>old.id or new.code<>old.code or new.created_at<>old.created_at then raise exception 'Immutable creator identity';end if;
 new.updated_at=now();return new;
end$$;
create trigger immutable_creator before update on public.creators for each row execute function public.creator_immutable_identity();
create function public.creator_admin_role(p_user uuid default auth.uid()) returns text language sql stable security definer set search_path='' as $$
 select role from public.creator_admins where user_id=p_user and enabled;
$$;
revoke all on function public.creator_admin_role(uuid) from public,anon,authenticated;
grant execute on function public.creator_admin_role(uuid) to service_role;
-- RLS checks use only the authenticated subject, never a caller-selected identity.
create function public.my_creator_admin_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.creator_admins where user_id=auth.uid() and enabled;
$$;
revoke all on function public.my_creator_admin_role() from public,anon;
grant execute on function public.my_creator_admin_role() to authenticated,service_role;
alter table public.creator_admins enable row level security;
alter table public.creators enable row level security;
alter table public.creator_links enable row level security;
alter table public.creator_redirect_daily enable row level security;
alter table public.creator_events enable row level security;
alter table public.creator_lead_attribution enable row level security;
alter table public.creator_admin_audit enable row level security;
revoke all on public.creator_admins,public.creators,public.creator_links,public.creator_redirect_daily,public.creator_events,public.creator_lead_attribution,public.creator_admin_audit from public,anon,authenticated;
grant select on public.creator_admins to authenticated;
create policy own_creator_role on public.creator_admins for select to authenticated using(user_id=auth.uid());
grant select,insert,update on public.creators,public.creator_links to authenticated;
create policy creator_read on public.creators for select to authenticated using(public.my_creator_admin_role() in ('owner','manager','viewer'));
create policy creator_insert on public.creators for insert to authenticated with check(public.my_creator_admin_role() in ('owner','manager'));
create policy creator_update on public.creators for update to authenticated using(public.my_creator_admin_role() in ('owner','manager')) with check(public.my_creator_admin_role() in ('owner','manager'));
create policy link_read on public.creator_links for select to authenticated using(public.my_creator_admin_role() in ('owner','manager','viewer'));
create policy link_insert on public.creator_links for insert to authenticated with check(public.my_creator_admin_role() in ('owner','manager'));
create policy link_update on public.creator_links for update to authenticated using(public.my_creator_admin_role() in ('owner','manager')) with check(public.my_creator_admin_role() in ('owner','manager'));
grant usage,select on sequence public.creator_code_sequence to authenticated,service_role;
grant all on public.creator_admins,public.creators,public.creator_links,public.creator_redirect_daily,public.creator_events,public.creator_lead_attribution,public.creator_admin_audit to service_role;
grant usage,select on sequence public.creator_events_id_seq,public.creator_admin_audit_id_seq to service_role;
-- Server-only active resolution. Never exposes creator contacts/notes to visitors.
create view public.creator_links_public with (security_invoker=true) as
 select l.*,c.code as creator_code from public.creator_links l join public.creators c on c.id=l.creator_id where l.enabled and c.status='active';
revoke all on public.creator_links_public from public,anon,authenticated;
grant select on public.creator_links_public to service_role;
create function public.creator_record_redirect(p_link uuid,p_preview boolean,p_campaign text) returns boolean language plpgsql security invoker set search_path='' as $$begin
 if not exists(select 1 from public.creator_links_public where id=p_link) then return false;end if;
 insert into public.creator_redirect_daily(day,link_id,campaign,preview,total) values(current_date,p_link,p_campaign,p_preview,1)
 on conflict(day,link_id,campaign,preview) do update set total=public.creator_redirect_daily.total+1;return true;
end$$;
create function public.creator_record_event(p_name text,p_key text,p_session uuid,p_first jsonb,p_last jsonb,p_form text default '',p_lead text default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare inserted_count integer;first_id uuid;last_id uuid;first_at timestamptz;last_at timestamptz;
begin
 last_id=(p_last->>'link_id')::uuid;last_at=to_timestamp((p_last->>'at')::numeric/1000);
 if last_at>now()+interval '1 minute' or last_at<now()-interval '90 days' or not exists(select 1 from public.creator_links_public where id=last_id and creator_id=(p_last->>'creator_id')::uuid and creator_code=p_last->>'creator_code') then return jsonb_build_object('ok',false);end if;
 if p_first is not null then
  first_id=(p_first->>'link_id')::uuid;first_at=to_timestamp((p_first->>'at')::numeric/1000);
  if first_at>now()+interval '1 minute' or first_at<now()-interval '90 days' or not exists(select 1 from public.creator_links_public where id=first_id and creator_id=(p_first->>'creator_id')::uuid and creator_code=p_first->>'creator_code') then first_id=null;first_at=null;end if;
 end if;
 if p_name='generate_lead' and p_lead is not null and exists(select 1 from public.creator_lead_attribution where lead_key=p_lead) then return jsonb_build_object('ok',true,'inserted',false);end if;
 insert into public.creator_events(name,event_key,session_id,first_link_id,last_link_id,first_campaign,last_campaign,first_touch_at,last_touch_at,form_id)
 values(p_name,p_key,p_session,first_id,last_id,case when first_id is not null then p_first->>'campaign' end,p_last->>'campaign',first_at,last_at,p_form)
 on conflict(name,event_key) do nothing;
 get diagnostics inserted_count = row_count;
 if p_lead is not null then
  if p_name not in ('generate_lead','early_access_signup') then raise exception 'invalid lead event';end if;
  insert into public.creator_lead_attribution(lead_key,first_link_id,last_link_id,first_touch_at,last_touch_at) values(p_lead,first_id,last_id,first_at,last_at) on conflict(lead_key) do nothing;
 end if;
 return jsonb_build_object('ok',true,'inserted',inserted_count=1);
end$$;
create function public.creator_performance(p_from timestamptz,p_to timestamptz,p_campaign text default null,p_model text default 'last') returns jsonb
language sql stable security invoker set search_path='' as $$
 with e as(select case when p_model='first' then first_link_id else last_link_id end link_id,name from public.creator_events
 where occurred_at>=p_from and occurred_at<p_to and (p_campaign is null or case when p_model='first' then first_campaign else last_campaign end=p_campaign)),
 counts as(select link_id,count(*) filter(where name='creator_landing') landings,count(*) filter(where name='quiz_start') quiz_starts,count(*) filter(where name='quiz_complete') quiz_completions,count(*) filter(where name='generate_lead') leads,count(*) filter(where name='survey_complete') surveys,count(*) filter(where name='early_access_signup') signups from e group by link_id),
 redirects as(select link_id,sum(total) requests,sum(total) filter(where preview) previews from public.creator_redirect_daily where day>=p_from::date and day<p_to::date and(p_campaign is null or campaign=p_campaign) group by link_id)
 select coalesce(jsonb_agg(jsonb_build_object('link_id',l.id,'creator_id',l.creator_id,'placement',l.placement,'campaign',l.campaign,'platform',l.platform,'redirects',coalesce(r.requests,0),'previews',coalesce(r.previews,0),'landings',coalesce(c.landings,0),'quiz_starts',coalesce(c.quiz_starts,0),'quiz_completions',coalesce(c.quiz_completions,0),'leads',coalesce(c.leads,0),'surveys',coalesce(c.surveys,0),'signups',coalesce(c.signups,0))),'[]'::jsonb)
 from public.creator_links l left join counts c on c.link_id=l.id left join redirects r on r.link_id=l.id;
$$;
revoke all on function public.creator_record_redirect(uuid,boolean,text),public.creator_record_event(text,text,uuid,jsonb,jsonb,text,text),public.creator_performance(timestamptz,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.creator_record_redirect(uuid,boolean,text),public.creator_record_event(text,text,uuid,jsonb,jsonb,text,text),public.creator_performance(timestamptz,timestamptz,text,text) to service_role;
comment on table public.creator_events is 'Consented first-party events only, no raw email, IP, profile, answers, URL or user-agent. Client quiz events are not independently verified purchases.';
comment on table public.creator_lead_attribution is 'Keyed HMAC email reference; pseudonymous personal data, not anonymous. Existing leads stay in Google Sheets.';
-- Run via the same project scheduler daily (documented setup); no public cleanup endpoint.
create function public.creator_retention_cleanup() returns void language plpgsql security invoker set search_path='' as $$begin
 delete from public.creator_events where occurred_at<now()-interval '90 days';
 delete from public.creator_lead_attribution where created_at<now()-interval '365 days';
 delete from public.creator_redirect_daily where day<current_date-365;
 delete from public.creator_admin_audit where occurred_at<now()-interval '365 days';
end$$;
revoke all on function public.creator_retention_cleanup() from public,anon,authenticated;
grant execute on function public.creator_retention_cleanup() to service_role;
commit;
