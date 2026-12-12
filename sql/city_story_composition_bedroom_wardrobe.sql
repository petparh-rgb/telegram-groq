-- Add scoped solo bedroom pictures; retain all existing art, RLS and grants.
alter table public.city_story_compositions
 drop constraint city_story_compositions_composition_key_check,
 add constraint city_story_compositions_composition_key_check
 check (composition_key in (
  'homebedroom-sofia-seated','homebedroom-sofia-artem','homebedroom-sofia-artem-vlad',
  'homebedroom-sofia-cherry','homebedroom-sofia-plaid','homebedroom-sofia-black',
  'homebathroom-sofia-shower-front','homebathroom-sofia-shower-side','homebathroom-sofia-shower-back'
 ));
