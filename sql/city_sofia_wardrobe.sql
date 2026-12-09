-- Prepared artwork is private to the world where Sofia is a resident.
begin;
create table if not exists public.city_sofia_wardrobe (
  world_id text not null check (length(world_id) between 1 and 120),
  look text not null check (look ~ '^wardrobe-[a-z0-9-]{1,60}$'),
  data_base64 text not null check (length(data_base64) between 32 and 262144 and data_base64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
  primary key (world_id, look)
);
alter table public.city_sofia_wardrobe enable row level security;
revoke all on public.city_sofia_wardrobe from public, anon, authenticated, service_role;
grant select on public.city_sofia_wardrobe to service_role;
notify pgrst, 'reload schema';
commit;
