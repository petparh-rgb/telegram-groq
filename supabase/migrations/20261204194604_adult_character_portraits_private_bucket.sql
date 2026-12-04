-- Create a dedicated private bucket for adult-mode character portraits.
-- The regular character-portraits bucket remains public for normal avatars.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'adult-character-portraits',
  'adult-character-portraits',
  false,
  10485760,
  array['image/jpeg','image/png','image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

comment on column public.characters.portrait_18_url is
  'Private adult portrait reference (private:<object-path>) in adult-character-portraits; legacy public URLs are migrated by /secure_adult_portraits';
