begin;
set local lock_timeout = '4s';
-- Only expand the artwork keys. Preserve existing per-world scope, RLS,
-- service-role access, public/mature editions and all existing images.
alter table public.city_social_art drop constraint city_social_art_scene_key_check;
alter table public.city_social_art add constraint city_social_art_scene_key_check check
 (scene_key in ('cafe-window','restaurant-evening','home-window','home-vanity','night-window','restaurant-night',
                'bookshop','park-bench','late-piano','back-home',
                'gift-car-compact','gift-car-business','gift-car-luxury','vacation-coast',
                'gift-flowers-order','gift-perfume-set','gift-photo-album',
                'sofia-editorial-gallery-blue','sofia-editorial-flowers-suede',
                'sofia-editorial-park-riding','sofia-editorial-terrace-velvet'));
commit;
