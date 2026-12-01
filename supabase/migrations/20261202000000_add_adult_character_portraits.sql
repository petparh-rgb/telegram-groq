-- Separate adult-mode portraits from regular character portraits.
-- Existing portrait_url values remain untouched and continue to serve as the fallback.

alter table public.characters
  add column if not exists portrait_18_url text;

comment on column public.characters.portrait_18_url is
  'Public Supabase Storage URL for the character portrait used in 18+ stories';
