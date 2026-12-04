-- Canonicalize both authorized Telegram accounts into one shared owner scope.
-- The primary account remains the canonical key. Portrait upload wizards remain
-- per-chat by design; lock rows are ephemeral and are not migrated.
do $$
declare
  secondary_chat_id constant text := '8881644748';
  canonical_chat_id constant text := '965384840';
begin
  -- Refuse ambiguous active-state/settings collisions instead of silently
  -- discarding one account's current story or manually authored relationship rules.
  if exists (select 1 from public.bot_chat_state where chat_id = secondary_chat_id)
     and exists (select 1 from public.bot_chat_state where chat_id = canonical_chat_id) then
    raise exception 'Shared-world migration stopped: both accounts have bot_chat_state rows';
  end if;

  if exists (select 1 from public.chat_relationship_settings where chat_id = secondary_chat_id)
     and exists (select 1 from public.chat_relationship_settings where chat_id = canonical_chat_id) then
    raise exception 'Shared-world migration stopped: both accounts have relationship settings; reconcile them explicitly first';
  end if;

  if exists (
    select 1
    from public.user_profiles secondary
    join public.user_profiles canonical
      on canonical.telegram_user_id = canonical_chat_id::bigint
    where secondary.telegram_user_id = secondary_chat_id::bigint
  ) then
    raise exception 'Shared-world migration stopped: both accounts have user profiles; reconcile them explicitly first';
  end if;

  if exists (
    select 1
    from public.character_user_relationships secondary
    join public.character_user_relationships canonical
      on canonical.character_id = secondary.character_id
     and canonical.telegram_user_id = canonical_chat_id::bigint
    where secondary.telegram_user_id = secondary_chat_id::bigint
  ) then
    raise exception 'Shared-world migration stopped: duplicate character/player relationship rows require reconciliation';
  end if;

  if exists (
    select 1 from public.bot_chat_locks
    where chat_id = secondary_chat_id and expires_at > now()
  ) then
    raise exception 'Shared-world migration stopped: secondary account still holds an active chat lock; retry after it expires';
  end if;

  -- Durable story and call chronology.
  update public.stories
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  update public.calls
     set chat_id = canonical_chat_id::bigint
   where chat_id = secondary_chat_id::bigint;

  update public.story_world_states
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  update public.story_world_events
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  update public.story_fact_archive
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  update public.story_generation_modes
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  -- One active story and one set of relationship rules for the shared owner.
  update public.bot_chat_state
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  update public.chat_relationship_settings
     set chat_id = canonical_chat_id
   where chat_id = secondary_chat_id;

  -- Player identity and character ownership are shared as well.
  update public.user_profiles
     set telegram_user_id = canonical_chat_id::bigint
   where telegram_user_id = secondary_chat_id::bigint;

  update public.character_user_relationships
     set telegram_user_id = canonical_chat_id::bigint
   where telegram_user_id = secondary_chat_id::bigint;

  update public.characters
     set owner_telegram_id = canonical_chat_id::bigint
   where owner_telegram_id = secondary_chat_id::bigint;

  -- Expired locks are disposable leases. Per-account portrait upload state is
  -- intentionally left untouched so one account cannot consume the other's wizard.
  delete from public.bot_chat_locks
   where chat_id = secondary_chat_id and expires_at <= now();

  if exists (select 1 from public.stories where chat_id = secondary_chat_id)
     or exists (select 1 from public.calls where chat_id = secondary_chat_id::bigint)
     or exists (select 1 from public.story_world_states where chat_id = secondary_chat_id)
     or exists (select 1 from public.story_world_events where chat_id = secondary_chat_id)
     or exists (select 1 from public.story_fact_archive where chat_id = secondary_chat_id)
     or exists (select 1 from public.story_generation_modes where chat_id = secondary_chat_id)
     or exists (select 1 from public.bot_chat_state where chat_id = secondary_chat_id)
     or exists (select 1 from public.chat_relationship_settings where chat_id = secondary_chat_id)
     or exists (select 1 from public.user_profiles where telegram_user_id = secondary_chat_id::bigint)
     or exists (select 1 from public.character_user_relationships where telegram_user_id = secondary_chat_id::bigint)
     or exists (select 1 from public.characters where owner_telegram_id = secondary_chat_id::bigint) then
    raise exception 'Shared-world migration postcondition failed: secondary account rows remain';
  end if;
end
$$;