-- Add the exact Sofia/Artem/Vlad bedroom scene without changing existing art or privileges.
begin;
alter table public.city_story_compositions
  drop constraint if exists city_story_compositions_composition_key_check,
  add constraint city_story_compositions_composition_key_check
    check (composition_key in ('homebedroom-sofia-seated','homebedroom-sofia-artem','homebedroom-sofia-artem-vlad'));
notify pgrst, 'reload schema';
commit;
