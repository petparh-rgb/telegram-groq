-- Apply once before deploying the City meeting writer. Older events have no
-- private effects to replay. Existing diary and model projections omit this column.
begin;
set local lock_timeout = '4s';
alter table public.bot_world_events add column if not exists city_meeting jsonb
 constraint bot_world_events_city_meeting_check check (
   city_meeting is null or (
     event_type = 'offscreen' and jsonb_typeof(city_meeting) = 'object'
     and octet_length(city_meeting::text) <= 16384
     and city_meeting->>'version' = '1'
     and city_meeting->>'plan_id' ~ '^[0-9a-f]{32}$'
     and jsonb_typeof(city_meeting->'city_ms') = 'number'
     and jsonb_typeof(city_meeting->'observed_city_at') = 'string'
     and event_key in (
       'lw-public-dialogue:' || world_id::text || ':' || (city_meeting->>'plan_id'),
       'lw-public-activity:' || world_id::text || ':' || (city_meeting->>'plan_id')
     )
   ) is true
 );
comment on column public.bot_world_events.city_meeting is
 'Private validated meeting effects and original City time for checkpoint recovery. Never include in public diary text.';
notify pgrst, 'reload schema';
commit;
