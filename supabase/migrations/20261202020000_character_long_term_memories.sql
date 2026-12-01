-- Persistent, character-specific memories shared across separate stories.
-- The bot accesses this table with the Supabase service role.
create table if not exists public.character_long_term_memories (
  id uuid primary key default gen_random_uuid(),
  character_id text not null,
  memory text not null,
  importance integer not null default 3,
  created_at timestamptz not null default now()
);

create index if not exists character_long_term_memories_character_idx
  on public.character_long_term_memories (character_id, importance desc, created_at desc);

alter table public.character_long_term_memories enable row level security;
revoke all on public.character_long_term_memories from anon, authenticated;
grant all on public.character_long_term_memories to service_role;
