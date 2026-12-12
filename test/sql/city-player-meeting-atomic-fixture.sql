-- Isolated PostgreSQL only. Use city-npc-openings-fixture and created roles.
alter table public.bot_worlds add column owner_chat_id text;
alter table public.stories add column profanity_level text, add column adult_scene_style text;
alter table public.bot_world_states add column world_state jsonb not null default '{}', add column last_simulated_at timestamptz not null default now();
alter table public.bot_chat_state add column updated_at timestamptz not null default now();
grant select on public.bot_worlds,public.bot_world_accounts,public.city_world_residents to service_role;
grant select,update on public.bot_world_states,public.bot_city_positions to service_role;
insert into public.bot_worlds(id,owner_chat_id) values ('11111111-1111-4111-8111-111111111111','111');
insert into public.bot_world_accounts values (111,'11111111-1111-4111-8111-111111111111');
insert into public.characters values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Алина','28');
insert into public.city_world_residents values ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.bot_city_positions values ('11111111-1111-4111-8111-111111111111','cafe','2026-12-10 14:00:00+00');
insert into public.bot_world_states(world_id,updated_at,world_state)
values ('11111111-1111-4111-8111-111111111111','2026-12-10 14:00:00+00','{
 "city_clock":{"rate":12,"revision":0,"realAnchorMs":1796911200000,"cityAnchorMs":1796911200000},
 "unrelated_wallet":{"balance":975},
 "per_character":{"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa":{"public_location_id":"cafe","public_location_at":"2026-12-10T14:00:00Z"}},
 "city_player_invitations":{"version":1,"items":[
  {"id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","status":"accepted","direction":"from_max","createdAt":1796907600000,"characterId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","locationId":"cafe","startsAt":1796910900000,"endsAt":1796918100000}
 ]}
}');
create table public.bot_world_events(
 world_id uuid not null references public.bot_worlds(id),
 source_story_id uuid references public.stories(id) on delete set null,
 event_key text unique, event_type text not null, occurred_at timestamptz not null default now(),
 description text not null, participant_ids jsonb not null, known_by jsonb not null, importance int not null default 2
);
grant select,insert on public.bot_world_events to service_role;
\ir ../../sql/city-meeting-events.sql
-- The event migration can safely be re-applied before the app is upgraded.
\ir ../../sql/city-meeting-events.sql
