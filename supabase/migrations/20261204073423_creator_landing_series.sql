create function public.creator_landing_series(p_from timestamptz,p_to timestamptz,p_campaign text,p_model text)
returns table(day date, landings bigint)
language sql stable security invoker set search_path='' as $$
 select (occurred_at at time zone 'UTC')::date,count(*)
 from public.creator_events
 where name='creator_landing' and occurred_at>=p_from and occurred_at<p_to
 and (p_model<>'first' or first_link_id is not null)
 and (p_campaign is null or (case when p_model='first' then first_campaign else last_campaign end)=p_campaign)
 group by 1
 order by 1;
$$;
revoke all on function public.creator_landing_series(timestamptz,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.creator_landing_series(timestamptz,timestamptz,text,text) to service_role;
