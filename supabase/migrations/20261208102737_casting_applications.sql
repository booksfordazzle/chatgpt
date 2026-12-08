create table public.casting_applications (
  id uuid primary key,
  receipt_hash text not null,
  details jsonb not null,
  files jsonb not null check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 4),
  notice jsonb not null,
  consented_at timestamptz not null,
  submitted_at timestamptz,
  expires_at timestamptz not null
);

create index casting_applications_expiration on public.casting_applications (expires_at);
alter table public.casting_applications enable row level security;
revoke all on public.casting_applications from public, anon, authenticated;
grant select, insert, update, delete on public.casting_applications to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'casting-private', 'casting-private', false, 47185920,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
);

-- Restrictive policies protect this bucket even if another feature adds a broader Storage policy.
create policy casting_bucket_is_private on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'casting-private')
  with check (bucket_id <> 'casting-private');
