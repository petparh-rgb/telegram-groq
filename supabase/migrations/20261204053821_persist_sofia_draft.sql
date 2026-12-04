create table if not exists public.bot_sofia_drafts (
  draft_key text primary key check (draft_key = 'owner'),
  draft jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.bot_sofia_drafts enable row level security;
revoke all on table public.bot_sofia_drafts from public, anon, authenticated;
grant all on table public.bot_sofia_drafts to service_role;
