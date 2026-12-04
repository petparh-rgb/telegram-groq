-- Promote already archived, confirmed story facts into the shared world ledger.
-- The event key matches src/world-fact-sync.js and makes the backfill idempotent.
insert into public.bot_world_events (
  world_id,
  source_story_id,
  event_key,
  event_type,
  occurred_at,
  description,
  participant_ids,
  known_by,
  importance
)
select
  story.world_id,
  fact.story_id,
  'story_fact:' || fact.story_id::text || ':' || md5(fact.fact_key),
  'story_fact',
  fact.occurred_at,
  fact.fact,
  fact.participant_ids,
  fact.known_by,
  fact.importance
from public.story_fact_archive fact
join public.stories story on story.id = fact.story_id
where story.world_id is not null
on conflict (event_key) do nothing;

do $$
begin
  if exists (
    select 1
    from public.story_fact_archive fact
    join public.stories story on story.id = fact.story_id
    where story.world_id is not null
      and not exists (
        select 1
        from public.bot_world_events event
        where event.event_key = 'story_fact:' || fact.story_id::text || ':' || md5(fact.fact_key)
      )
  ) then
    raise exception 'Story fact world-ledger backfill is incomplete';
  end if;
end
$$;
