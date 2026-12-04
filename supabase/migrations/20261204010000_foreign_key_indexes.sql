-- Add indexes for foreign-key columns that are not already covered by a
-- leading index column. These improve parent-row deletes/updates and joins.
-- All statements are idempotent and do not alter existing rows.

create index if not exists call_messages_character_id_idx
  on public.call_messages (character_id);

create index if not exists calls_caller_id_idx
  on public.calls (caller_id);

create index if not exists calls_receiver_id_idx
  on public.calls (receiver_id);

create index if not exists calls_story_id_idx
  on public.calls (story_id);

create index if not exists character_relationships_target_character_id_idx
  on public.character_relationships (target_character_id);

create index if not exists memories_character_id_idx
  on public.memories (character_id);

create index if not exists memories_story_id_idx
  on public.memories (story_id);

create index if not exists messages_character_id_idx
  on public.messages (character_id);

create index if not exists messages_story_id_idx
  on public.messages (story_id);

create index if not exists story_characters_character_id_idx
  on public.story_characters (character_id);
