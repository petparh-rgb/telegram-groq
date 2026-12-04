alter table public.characters
  add column if not exists goals text not null default '',
  add column if not exists initiative smallint not null default 8 check (initiative between 1 and 10),
  add column if not exists behavior_rules text not null default '';
