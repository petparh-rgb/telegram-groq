-- Prepared story artwork; bytes are served only after server-side story authorization.
begin;
create table if not exists public.city_story_compositions (
  world_id text not null check (length(world_id) between 1 and 120),
  composition_key text not null check (composition_key = 'homebedroom-sofia-seated'),
  data_base64 text not null check (
    length(data_base64) between 32 and 650000 and length(data_base64) % 4 = 0
    and data_base64 ~ '^[A-Za-z0-9+/]+={0,2}$'
  ),
  primary key (world_id, composition_key)
);
alter table public.city_story_compositions enable row level security;
revoke all on public.city_story_compositions from public, anon, authenticated, service_role;
grant select on public.city_story_compositions to service_role;
notify pgrst, 'reload schema';
commit;
