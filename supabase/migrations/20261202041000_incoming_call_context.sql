alter table public.calls
  add column if not exists context text;
