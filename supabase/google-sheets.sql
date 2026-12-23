-- Sambungan Google Sheets per lembaga. Hanya backend (service role) yang boleh mengakses.
create table if not exists public.google_connections (
  institution_id uuid primary key references public.institutions (id) on delete cascade,
  spreadsheet_id text not null unique,
  refresh_token text not null,
  data_hash text,
  last_checked_at timestamptz,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
alter table public.google_connections enable row level security;
revoke all on public.google_connections from anon, authenticated;
