-- Add the three private bathroom scenes; preserve all earlier keys and grants.
begin;
alter table public.city_story_compositions
 drop constraint city_story_compositions_composition_key_check,
 add constraint city_story_compositions_composition_key_check
 check (composition_key in (
  'homebedroom-sofia-seated','homebedroom-sofia-artem','homebedroom-sofia-artem-vlad',
  'homebathroom-sofia-shower-front','homebathroom-sofia-shower-side','homebathroom-sofia-shower-back'
 ));
commit;
