create table if not exists public.story_scene_states (
  story_id uuid primary key references public.stories(id) on delete cascade,
  state text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists story_scene_states_updated_at_idx
  on public.story_scene_states (updated_at desc);

alter table public.story_scene_states enable row level security;

revoke all on public.story_scene_states from anon, authenticated;
grant all on public.story_scene_states to service_role;
