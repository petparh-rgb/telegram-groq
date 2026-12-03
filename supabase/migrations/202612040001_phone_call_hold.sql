-- Draft schema support for resumable phone calls.
-- This migration is intentionally not applied to production while the feature remains unintegrated.
alter table public.calls
  add column if not exists last_resumed_at timestamptz;
