create table if not exists public.city_social_art (
 world_id uuid not null references public.bot_worlds(id) on delete cascade,
 scene_key text not null check (scene_key in ('cafe-window','restaurant-evening','home-window','home-vanity','night-window','restaurant-night')),
 data_base64 text not null check (length(data_base64) between 4 and 270000 and length(data_base64)%4=0),
 primary key(world_id,scene_key)
);
alter table public.city_social_art enable row level security;
revoke all on public.city_social_art from public, anon, authenticated;
grant select,insert,update on public.city_social_art to service_role;
