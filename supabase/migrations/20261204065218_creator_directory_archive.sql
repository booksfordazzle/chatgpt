alter table public.creators
  add column if not exists deleted_at timestamptz,
  add column if not exists partner_record jsonb;

create unique index if not exists creators_partner_record_id
  on public.creators ((partner_record->>'id'))
  where partner_record is not null;
