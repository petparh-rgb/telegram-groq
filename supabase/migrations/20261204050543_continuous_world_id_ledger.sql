-- Create one stable world identity for the owner's two authorized Telegram accounts.
-- Legacy story-local state/events are copied, not deleted, so the migration is reversible.
do $$
declare
  secondary_chat_id constant text := '8881644748';
  canonical_chat_id constant text := '965384840';
  shared_world_id uuid;
begin
  create table if not exists public.bot_worlds (
    id uuid primary key default gen_random_uuid(),
    owner_chat_id text not null unique,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create table if not exists public.bot_world_accounts (
    world_id uuid not null references public.bot_worlds(id) on delete cascade,
    telegram_user_id bigint not null unique,
    created_at timestamptz not null default now(),
    primary key (world_id, telegram_user_id)
  );

  create table if not exists public.bot_world_states (
    world_id uuid primary key references public.bot_worlds(id) on delete cascade,
    world_state jsonb not null default '{}'::jsonb,
    last_simulated_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );

  create table if not exists public.bot_world_events (
    id uuid primary key default gen_random_uuid(),
    world_id uuid not null references public.bot_worlds(id) on delete cascade,
    source_story_id uuid references public.stories(id) on delete set null,
    legacy_event_id uuid unique,
    event_key text unique,
    event_type text not null default 'event',
    occurred_at timestamptz not null default now(),
    description text not null,
    participant_ids jsonb not null default '[]'::jsonb,
    known_by jsonb not null default '[]'::jsonb,
    importance integer not null default 2,
    created_at timestamptz not null default now()
  );

  alter table public.stories add column if not exists world_id uuid;

  if exists (
    select 1 from public.stories
    where chat_id is null
       or chat_id not in (canonical_chat_id, secondary_chat_id)
  ) then
    raise exception 'World migration stopped: stories exist outside the two authorized owner accounts';
  end if;

  if exists (
    select 1 from public.bot_world_accounts
    where telegram_user_id in (canonical_chat_id::bigint, secondary_chat_id::bigint)
      and world_id <> coalesce(
        (select id from public.bot_worlds where owner_chat_id = canonical_chat_id limit 1),
        '00000000-0000-0000-0000-000000000000'::uuid
      )
  ) then
    raise exception 'World migration stopped: an authorized account is already assigned to a different world';
  end if;

  insert into public.bot_worlds (owner_chat_id)
  values (canonical_chat_id)
  on conflict (owner_chat_id) do update
    set updated_at = now()
  returning id into shared_world_id;

  insert into public.bot_world_accounts (world_id, telegram_user_id)
  values
    (shared_world_id, canonical_chat_id::bigint),
    (shared_world_id, secondary_chat_id::bigint)
  on conflict (telegram_user_id) do update
    set world_id = excluded.world_id;

  update public.stories
     set world_id = shared_world_id
   where chat_id in (canonical_chat_id, secondary_chat_id)
     and (world_id is null or world_id = shared_world_id);

  if exists (select 1 from public.stories where world_id is distinct from shared_world_id) then
    raise exception 'World migration stopped: at least one story could not be assigned to the shared world';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'stories_world_id_fkey'
      and conrelid = 'public.stories'::regclass
  ) then
    alter table public.stories
      add constraint stories_world_id_fkey
      foreign key (world_id) references public.bot_worlds(id);
  end if;

  alter table public.stories alter column world_id set not null;

  -- Merge per-character state from all story-local rows, choosing the most
  -- recently updated value for each character while retaining the latest summary.
  with per_character as (
    select distinct on (entry.key)
      entry.key,
      entry.value
    from public.story_world_states state
    cross join lateral jsonb_each(
      case
        when jsonb_typeof(state.world_state->'per_character') = 'object'
          then state.world_state->'per_character'
        else '{}'::jsonb
      end
    ) as entry(key, value)
    order by entry.key, state.updated_at desc, state.last_simulated_at desc
  ),
  latest_state as (
    select world_state
    from public.story_world_states
    order by updated_at desc, last_simulated_at desc
    limit 1
  ),
  merged_state as (
    select
      jsonb_build_object(
        'world_summary',
          coalesce((select world_state->'world_summary' from latest_state), to_jsonb(''::text)),
        'per_character',
          coalesce((select jsonb_object_agg(key, value) from per_character), '{}'::jsonb),
        'last_contact_at',
          (select max(nullif(state.world_state->>'last_contact_at', '')) from public.story_world_states state)
      ) as world_state,
      coalesce((select max(last_simulated_at) from public.story_world_states), now()) as last_simulated_at,
      coalesce((select min(created_at) from public.story_world_states), now()) as created_at,
      coalesce((select max(updated_at) from public.story_world_states), now()) as updated_at
  )
  insert into public.bot_world_states (world_id, world_state, last_simulated_at, created_at, updated_at)
  select shared_world_id, world_state, last_simulated_at, created_at, updated_at
  from merged_state
  on conflict (world_id) do nothing;

  -- Preserve every legacy event and its exact knowledge boundary.
  insert into public.bot_world_events (
    world_id, source_story_id, legacy_event_id, event_key, event_type,
    occurred_at, description, participant_ids, known_by, importance, created_at
  )
  select
    shared_world_id,
    event.story_id,
    event.id,
    'legacy:' || event.id::text,
    'legacy_story_event',
    event.occurred_at,
    event.description,
    event.participant_ids,
    event.known_by,
    event.importance,
    event.created_at
  from public.story_world_events event
  join public.stories story on story.id = event.story_id
  where story.world_id = shared_world_id
  on conflict (legacy_event_id) do nothing;

  alter table public.bot_worlds enable row level security;
  alter table public.bot_world_accounts enable row level security;
  alter table public.bot_world_states enable row level security;
  alter table public.bot_world_events enable row level security;

  revoke all on public.bot_worlds from anon, authenticated;
  revoke all on public.bot_world_accounts from anon, authenticated;
  revoke all on public.bot_world_states from anon, authenticated;
  revoke all on public.bot_world_events from anon, authenticated;
  grant all on public.bot_worlds to service_role;
  grant all on public.bot_world_accounts to service_role;
  grant all on public.bot_world_states to service_role;
  grant all on public.bot_world_events to service_role;

  create index if not exists stories_world_id_created_at_idx
    on public.stories (world_id, created_at desc);
  create index if not exists bot_world_events_world_occurred_idx
    on public.bot_world_events (world_id, occurred_at desc);
  create index if not exists bot_world_events_source_story_idx
    on public.bot_world_events (source_story_id);

  if (select count(*) from public.bot_world_accounts where world_id = shared_world_id) <> 2 then
    raise exception 'World migration postcondition failed: expected exactly two owner accounts';
  end if;
  if (select count(*) from public.stories where world_id = shared_world_id)
     <> (select count(*) from public.stories) then
    raise exception 'World migration postcondition failed: not all stories belong to the shared world';
  end if;
end
$$;