-- Optional 2D assets derived from approved, existing portraits. Keep media private.
begin;
create table if not exists public.city_resident_cutouts (
  world_id uuid not null,
  character_id uuid not null,
  data_base64 text not null check (length(data_base64) between 32 and 262144),
  primary key (world_id, character_id),
  foreign key (world_id, character_id)
    references public.city_world_residents(world_id, character_id) on delete cascade
);
alter table public.city_resident_cutouts enable row level security;
revoke all on public.city_resident_cutouts from public, anon, authenticated, service_role;
grant select on public.city_resident_cutouts to service_role;
commit;
