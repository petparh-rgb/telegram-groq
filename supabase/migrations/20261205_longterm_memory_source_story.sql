-- Give each character one durable long-term memory row per source story.
begin;

alter table public.character_long_term_memories
  add column if not exists source_story_id uuid;

-- Backfill the source ID from the marker already embedded in memory text.
update public.character_long_term_memories as memory
set source_story_id = substring(memory.memory from '\[story_id:([0-9a-fA-F-]{36})\]')::uuid
where memory.source_story_id is null
  and substring(memory.memory from '\[story_id:([0-9a-fA-F-]{36})\]') is not null
  and exists (
    select 1
    from public.stories as story
    where story.id = substring(memory.memory from '\[story_id:([0-9a-fA-F-]{36})\]')::uuid
  );

create unique index if not exists character_long_term_memories_character_story_unique
  on public.character_long_term_memories (character_id, source_story_id)
  where source_story_id is not null;

commit;
