-- Persist Telegram update identity so retries cannot duplicate a story turn.
alter table public.messages
  add column if not exists telegram_chat_id text,
  add column if not exists telegram_message_id bigint,
  add column if not exists reply_to_telegram_chat_id text,
  add column if not exists reply_to_telegram_message_id bigint,
  add column if not exists delivered_at timestamptz,
  add column if not exists processed_at timestamptz,
  add column if not exists turn_responder_ids jsonb,
  add column if not exists turn_generation_mode text;

create unique index if not exists messages_story_telegram_chat_message_unique
  on public.messages (story_id, telegram_chat_id, telegram_message_id)
  where telegram_chat_id is not null and telegram_message_id is not null;

create unique index if not exists messages_story_character_reply_to_chat_unique
  on public.messages (story_id, character_id, reply_to_telegram_chat_id, reply_to_telegram_message_id)
  where reply_to_telegram_chat_id is not null
    and reply_to_telegram_message_id is not null
    and character_id is not null;

create index if not exists messages_story_reply_to_telegram_chat_message_idx
  on public.messages (story_id, reply_to_telegram_chat_id, reply_to_telegram_message_id)
  where reply_to_telegram_chat_id is not null and reply_to_telegram_message_id is not null;
