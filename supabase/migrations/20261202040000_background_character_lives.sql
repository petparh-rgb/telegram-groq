-- Persistent off-screen life for characters in an active story.
create table if not exists public.story_world_states (
  story_id uuid primary key references public.stories(id) on delete cascade,
  chat_id text not null,
  last_simulated_at timestamptz not null default now(),
  world_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists story_world_states_chat_idx
  on public.story_world_states (chat_id);

create table if not exists public.story_world_events (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  chat_id text not null,
  occurred_at timestamptz not null default now(),
  description text not null,
  participant_ids jsonb not null default '[]'::jsonb,
  known_by jsonb not null default '[]'::jsonb,
  importance integer not null default 2 check (importance between 1 and 5),
  created_at timestamptz not null default now()
);

create index if not exists story_world_events_story_time_idx
  on public.story_world_events (story_id, occurred_at desc);

alter table public.story_world_states enable row level security;
alter table public.story_world_events enable row level security;

revoke all on public.story_world_states from anon, authenticated;
revoke all on public.story_world_events from anon, authenticated;
grant all on public.story_world_states to service_role;
grant all on public.story_world_events to service_role;
