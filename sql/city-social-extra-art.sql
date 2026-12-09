begin;
set local lock_timeout = '4s';
alter table public.city_social_art add column if not exists published_at_city timestamptz;
alter table public.city_social_art drop constraint if exists city_social_art_scene_key_check;
alter table public.city_social_art add constraint city_social_art_scene_key_check check
 (scene_key in ('cafe-window','restaurant-evening','home-window','home-vanity','night-window','restaurant-night',
                'bookshop','park-bench','late-piano','back-home'));
commit;
