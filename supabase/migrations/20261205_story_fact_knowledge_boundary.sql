-- Restore direct-witness boundaries for archived story facts.
-- Explicitly shared knowledge remains represented by separate disclosure events.
begin;

update public.story_fact_archive as fact
set known_by = (
  select coalesce(jsonb_agg(allowed.value order by allowed.ordinality), '[]'::jsonb)
  from jsonb_array_elements_text(coalesce(fact.known_by, '[]'::jsonb))
    with ordinality as allowed(value, ordinality)
  where coalesce(fact.participant_ids, '[]'::jsonb) ? allowed.value
)
where exists (
  select 1
  from jsonb_array_elements_text(coalesce(fact.known_by, '[]'::jsonb)) as known(value)
  where not (coalesce(fact.participant_ids, '[]'::jsonb) ? known.value)
);

update public.bot_world_events as event
set known_by = (
  select coalesce(jsonb_agg(allowed.value order by allowed.ordinality), '[]'::jsonb)
  from jsonb_array_elements_text(coalesce(event.known_by, '[]'::jsonb))
    with ordinality as allowed(value, ordinality)
  where coalesce(event.participant_ids, '[]'::jsonb) ? allowed.value
)
where event.event_type = 'story_fact'
  and exists (
    select 1
    from jsonb_array_elements_text(coalesce(event.known_by, '[]'::jsonb)) as known(value)
    where not (coalesce(event.participant_ids, '[]'::jsonb) ? known.value)
  );

commit;
