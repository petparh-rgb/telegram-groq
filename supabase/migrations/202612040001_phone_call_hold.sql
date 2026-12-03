-- Persistent hold/resume support for phone calls.
-- Existing active, ringing and completed calls are left untouched.
alter table public.calls
  add column if not exists held_at timestamptz,
  add column if not exists last_resumed_at timestamptz;

create index if not exists calls_chat_held_at_idx
  on public.calls (chat_id, held_at desc)
  where status = 'held';
