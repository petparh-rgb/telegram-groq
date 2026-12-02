alter table public.stories
  add column if not exists profanity_level text;

update public.stories
set profanity_level = 'moderate'
where adult_mode = true and profanity_level is null;

alter table public.stories
  alter column profanity_level set default 'moderate';

alter table public.stories
  drop constraint if exists stories_profanity_level_check;

alter table public.stories
  add constraint stories_profanity_level_check
  check (profanity_level is null or profanity_level in ('mild', 'moderate', 'expressive', 'strong'));
