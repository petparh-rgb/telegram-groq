create table if not exists public.bot_character_private_messages (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.bot_worlds(id) on delete cascade,
  source_story_id uuid references public.stories(id) on delete set null,
  sender_character_id uuid not null references public.characters(id) on delete cascade,
  recipient_character_id uuid not null references public.characters(id) on delete cascade,
  message_text text not null check (char_length(message_text) between 1 and 1200),
  event_key text not null unique,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint bot_character_private_messages_distinct_participants
    check (sender_character_id <> recipient_character_id)
);

create index if not exists bot_character_private_messages_sender_idx
  on public.bot_character_private_messages (world_id, sender_character_id, sent_at desc);
create index if not exists bot_character_private_messages_recipient_idx
  on public.bot_character_private_messages (world_id, recipient_character_id, sent_at desc);

alter table public.bot_character_private_messages enable row level security;
revoke all on table public.bot_character_private_messages from public, anon, authenticated;
grant all on table public.bot_character_private_messages to service_role;
