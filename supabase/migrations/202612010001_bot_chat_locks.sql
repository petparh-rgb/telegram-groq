-- Distributed per-chat lock used to coordinate multiple Railway replicas.
-- Apply this migration in Supabase before deploying the application revision.

create table if not exists public.bot_chat_locks (
  chat_id text primary key,
  lock_token uuid not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.bot_chat_locks enable row level security;
revoke all on public.bot_chat_locks from anon, authenticated;
revoke all on public.bot_chat_locks from public;

create or replace function public.acquire_bot_chat_lock(
  p_chat_id text,
  p_lock_token uuid,
  p_lease_seconds integer default 180
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  acquired boolean := false;
  lease_seconds integer := greatest(30, least(coalesce(p_lease_seconds, 180), 600));
begin
  if p_chat_id is null or length(p_chat_id) = 0 or p_lock_token is null then
    raise exception 'chat_id and lock_token are required';
  end if;

  insert into public.bot_chat_locks (chat_id, lock_token, expires_at, updated_at)
  values (p_chat_id, p_lock_token, now() + make_interval(secs => lease_seconds), now())
  on conflict (chat_id) do update
    set lock_token = excluded.lock_token,
        expires_at = excluded.expires_at,
        updated_at = now()
    where public.bot_chat_locks.expires_at <= now()
       or public.bot_chat_locks.lock_token = excluded.lock_token
  returning true into acquired;

  return coalesce(acquired, false);
end;
$$;

create or replace function public.release_bot_chat_lock(
  p_chat_id text,
  p_lock_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  released_count integer;
begin
  delete from public.bot_chat_locks
   where chat_id = p_chat_id
     and lock_token = p_lock_token;

  get diagnostics released_count = row_count;
  return released_count > 0;
end;
$$;

revoke all on function public.acquire_bot_chat_lock(text, uuid, integer) from public, anon, authenticated;
revoke all on function public.release_bot_chat_lock(text, uuid) from public, anon, authenticated;
grant execute on function public.acquire_bot_chat_lock(text, uuid, integer) to service_role;
grant execute on function public.release_bot_chat_lock(text, uuid) to service_role;


-- Persist the selected story so separate bot replicas share the same chat state.
create table if not exists public.bot_chat_state (
  chat_id text primary key,
  active_story_id text,
  updated_at timestamptz not null default now()
);

alter table public.bot_chat_state enable row level security;
revoke all on public.bot_chat_state from anon, authenticated;
revoke all on public.bot_chat_state from public;

create or replace function public.set_bot_active_story(
  p_chat_id text,
  p_story_id text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_chat_id is null or length(p_chat_id) = 0 or p_story_id is null or length(p_story_id) = 0 then
    raise exception 'chat_id and story_id are required';
  end if;

  insert into public.bot_chat_state (chat_id, active_story_id, updated_at)
  values (p_chat_id, p_story_id, now())
  on conflict (chat_id) do update
    set active_story_id = excluded.active_story_id,
        updated_at = now();

  return true;
end;
$$;

create or replace function public.clear_bot_active_story(p_chat_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_chat_id is null or length(p_chat_id) = 0 then
    raise exception 'chat_id is required';
  end if;

  insert into public.bot_chat_state (chat_id, active_story_id, updated_at)
  values (p_chat_id, null, now())
  on conflict (chat_id) do update
    set active_story_id = null,
        updated_at = now();

  return true;
end;
$$;

revoke all on function public.set_bot_active_story(text, text) from public, anon, authenticated;
revoke all on function public.clear_bot_active_story(text) from public, anon, authenticated;
grant execute on function public.set_bot_active_story(text, text) to service_role;
grant execute on function public.clear_bot_active_story(text) to service_role;
