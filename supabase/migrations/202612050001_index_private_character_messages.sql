-- Cover the three foreign keys on the private character-message ledger.
-- Existing world-scoped composite indexes start with world_id and therefore do
-- not cover deletes/updates on the referenced character/story rows.
create index if not exists bot_character_private_messages_sender_character_id_idx
  on public.bot_character_private_messages (sender_character_id);

create index if not exists bot_character_private_messages_recipient_character_id_idx
  on public.bot_character_private_messages (recipient_character_id);

create index if not exists bot_character_private_messages_source_story_id_idx
  on public.bot_character_private_messages (source_story_id);
