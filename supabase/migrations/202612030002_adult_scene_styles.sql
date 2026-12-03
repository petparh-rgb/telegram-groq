-- User-selectable writing style for adult scenes. Existing stories default to automatic.
alter table public.stories
  add column if not exists adult_scene_style text
  check (adult_scene_style in ('auto', 'natural', 'bold', 'vulgar'));

update public.stories
set adult_scene_style = 'auto'
where adult_mode = true and adult_scene_style is null;
