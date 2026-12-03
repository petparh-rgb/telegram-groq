-- Per-story response-generation mode. Existing stories default to individual mode.
create table if not exists public.story_generation_modes (
  story_id uuid primary key references public.stories(id) on delete cascade,
  chat_id text not null,
  mode text not null default 'individual'
    check (mode in ('individual', 'group')),
  updated_at timestamptz not null default now()
);

create index if not exists story_generation_modes_chat_id_idx
  on public.story_generation_modes (chat_id);

alter table public.story_generation_modes enable row level security;
revoke all on public.story_generation_modes from anon, authenticated;
grant all on public.story_generation_modes to service_role;
