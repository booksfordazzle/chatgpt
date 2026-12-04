alter table public.creators
  add column if not exists cost numeric check (cost between 0 and 1000000),
  add column if not exists avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creator-avatars', 'creator-avatars', false, 65536, array['image/webp'])
on conflict (id) do nothing;

create function public.creator_last_activity(p_to timestamptz,p_campaign text,p_model text)
returns table(creator_id uuid,last_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select l.creator_id,max(e.occurred_at)
 from public.creator_events e
 join public.creator_links l on l.id=case when p_model='first' then e.first_link_id else e.last_link_id end
 where e.occurred_at<p_to
 and (p_campaign is null or (case when p_model='first' then e.first_campaign else e.last_campaign end)=p_campaign)
 group by l.creator_id;
$$;
revoke all on function public.creator_last_activity(timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.creator_last_activity(timestamptz,text,text) to service_role;
