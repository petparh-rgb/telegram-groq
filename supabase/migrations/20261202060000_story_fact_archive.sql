-- Batched, source-linked fact index. Original messages remain the factual source of truth.
create table if not exists public.story_fact_archive_state (
  story_id uuid primary key references public.stories(id) on delete cascade,
  last_processed_created_at timestamptz,
  last_processed_message_id text,
  is_complete boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.story_fact_archive (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  chat_id text not null,
  fact text not null,
  fact_key text not null,
  source_message_ids jsonb not null default '[]'::jsonb,
  participant_ids jsonb not null default '[]'::jsonb,
  known_by jsonb not null default '[]'::jsonb,
  importance integer not null default 2 check (importance between 1 and 5),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (story_id, fact_key)
);

create index if not exists story_fact_archive_chat_time_idx
  on public.story_fact_archive (chat_id, occurred_at desc);

create index if not exists story_fact_archive_story_time_idx
  on public.story_fact_archive (story_id, occurred_at desc);

alter table public.story_fact_archive_state enable row level security;
alter table public.story_fact_archive enable row level security;

revoke all on public.story_fact_archive_state from anon, authenticated;
revoke all on public.story_fact_archive from anon, authenticated;
grant all on public.story_fact_archive_state to service_role;
grant all on public.story_fact_archive to service_role;
