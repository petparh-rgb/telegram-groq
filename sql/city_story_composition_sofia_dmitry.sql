-- Extend the art key allowlist; keep all old artwork and access rules.
alter table public.city_story_compositions
 drop constraint city_story_compositions_composition_key_check,
 add constraint city_story_compositions_composition_key_check
 check (composition_key in (
  'homebedroom-sofia-seated','homebedroom-sofia-artem','homebedroom-sofia-artem-vlad',
  'homebedroom-sofia-cherry','homebedroom-sofia-plaid','homebedroom-sofia-black',
  'homebedroom-sofia-artem-kiss','homebedroom-sofia-artem-bed-lean','homebedroom-sofia-artem-kneel',
  'homebedroom-sofia-artem-bed-edge',
  'homebedroom-sofia-artem-window-kiss',
  'homebedroom-sofia-artem-sofia-rests',
  'homebedroom-sofia-artem-artem-rests',
  'homebathroom-sofia-shower-front','homebathroom-sofia-shower-side','homebathroom-sofia-shower-back',
  'homeliving-sofia-couch-side','homeliving-sofia-couch-stand','homeliving-sofia-plaid',
  'homeliving-sofia-blue','homeliving-sofia-oat','homeliving-sofia-cherry',
  'homebedroom-sofia-dmitry-seated'
 ));
