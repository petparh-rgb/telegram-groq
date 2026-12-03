alter table public.calls
  add column if not exists continuity_summary text,
  add column if not exists continuity_pending_messages integer not null default 0;
