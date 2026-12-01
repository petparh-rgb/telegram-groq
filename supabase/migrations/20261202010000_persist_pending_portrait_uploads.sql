-- Persist portrait upload wizard state across Railway replicas.
create table if not exists public.bot_pending_portrait_uploads (
  chat_id text primary key,
  character_id text not null,
  mode text not null check (mode in ('normal', 'adult')),
  updated_at timestamptz not null default now()
);

alter table public.bot_pending_portrait_uploads enable row level security;
revoke all on public.bot_pending_portrait_uploads from anon, authenticated;
