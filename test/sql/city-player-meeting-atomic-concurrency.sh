#!/usr/bin/env bash
# Requires the isolated fixture, migration and SQL tests to have run.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
psql -X -v ON_ERROR_STOP=1 -Atc "BEGIN; SET LOCAL ROLE service_role; SELECT (public.test_open_meeting()->>'id') IS NOT NULL; SELECT pg_sleep(0.5); COMMIT" > "$tmp/first" &
first=$!
sleep 0.1
psql -X -v ON_ERROR_STOP=1 -Atc "SET ROLE service_role; SELECT (public.test_open_meeting()->>'id') IS NOT NULL" > "$tmp/second" &
second=$!
wait "$first"
wait "$second"
test "$(cat "$tmp/first" "$tmp/second" | grep -xc t)" = 1
test "$(cat "$tmp/first" "$tmp/second" | grep -xc f)" = 1
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare state jsonb; sid text; snap timestamptz;
begin
 select world_state,updated_at into state,snap from public.bot_world_states;
 select active_story_id into sid from public.bot_chat_state where chat_id='111';
 if (select count(*) from public.stories)<>1 or (select count(*) from public.story_characters)<>1
 or (select count(*) from public.story_generation_modes where mode='individual')<>1
 or state#>>'{city_player_invitations,items,0,status}' is distinct from 'met'
 or state#>>'{city_player_invitations,items,0,storyId}' is distinct from sid
 or state#>>'{city_clock,paused}' is distinct from 'true'
 or state#>>'{city_clock,rate}' is distinct from '12'
 or state#>>'{unrelated_wallet,balance}' is distinct from '975'
 then raise exception 'inconsistent atomic meeting'; end if;
 update public.bot_chat_state set active_story_id=null where chat_id='111';
 if public.test_open_meeting('111',snap) is not null or (select count(*) from public.stories)<>1
 then raise exception 'reopened consumed invitation'; end if;
end $$;
SQL
