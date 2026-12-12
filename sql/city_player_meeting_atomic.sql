begin;
set local lock_timeout = '4s';

-- One confirmed invitation creates at most one scene. World and city
-- observations were validated by the authenticated server before this call.
create or replace function public.city_open_player_meeting(
 p_world uuid,p_chat text,p_invitation uuid,p_character uuid,p_room text,p_player_at timestamptz,p_world_at timestamptz,
 p_real_ms bigint,p_city_ms bigint,p_title text,p_scene text,p_adult boolean
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 w public.bot_world_states%rowtype;
 active_id text; s uuid; invitation jsonb; person jsonb; clk jsonb; world_next jsonb; story jsonb;
 invite_index integer;
 seen_ms bigint; seen_city bigint; actor_name text; venue text; receipt text;
 waiting jsonb; checked_ms bigint; journal jsonb;
begin
 if p_world is null or p_chat is null or p_chat !~ '^[0-9]{1,19}$' or p_invitation is null or p_character is null
    or p_room is null or p_room !~ '^[a-z]{1,32}$' or p_player_at is null or p_world_at is null
    or p_real_ms is null or p_real_ms not between 0 and 8640000000000000
    or p_city_ms is null or p_city_ms not between 0 and 8640000000000000
    or p_title is null or length(btrim(p_title)) not between 1 and 200
    or p_scene is null or length(btrim(p_scene)) not between 1 and 1000 or p_adult is null then return null; end if;
 if not exists(select 1 from public.bot_worlds b join public.bot_world_accounts a on a.world_id=b.id
  where b.id=p_world and b.owner_chat_id=p_chat and a.telegram_user_id::text=p_chat) then return null; end if;

 -- Match the lock order of City NPC openings. Concurrent requests never
 -- decide based on a snapshot read before acquiring these row locks.
 insert into public.bot_chat_state(chat_id) values(p_chat) on conflict(chat_id) do nothing;
 select active_story_id into active_id from public.bot_chat_state where chat_id=p_chat for update;
 if active_id is not null then return null; end if;
 perform 1 from public.bot_city_positions where world_id=p_world and location_id=p_room and updated_at=p_player_at for update;
 if not found then return null; end if;
 select * into w from public.bot_world_states where world_id=p_world and updated_at=p_world_at for update;
 if not found or not exists(select 1 from public.city_world_residents where world_id=p_world and character_id=p_character)
  or w.world_state->>'pending_incoming_call' is not null
  or w.world_state#>>'{city_player_invitations,version}' is distinct from '1'
  or jsonb_typeof(w.world_state#>'{city_player_invitations,items}') is distinct from 'array' then return null; end if;

 select e.item,(e.ord-1)::integer into invitation,invite_index
  from jsonb_array_elements(w.world_state#>'{city_player_invitations,items}') with ordinality as e(item,ord)
  where e.item->>'id'=p_invitation::text
    and e.item->>'characterId'=p_character::text and e.item->>'locationId'=p_room
    and e.item->>'status'='accepted' and e.item->>'storyId' is null
    and jsonb_typeof(e.item->'startsAt')='number' and jsonb_typeof(e.item->'endsAt')='number'
    and (e.item->>'startsAt')::numeric<=p_city_ms and p_city_ms<(e.item->>'endsAt')::numeric;
 if not found then return null; end if;
 person:=w.world_state->'per_character'->p_character::text;
 if person->>'public_location_id' is distinct from p_room or person->>'public_location_at' is null
    or person->>'living_world_historical_public_at'=person->>'public_location_at'
    or coalesce(person->>'private_zone_id','')<>''
    or coalesce(person->>'living_world_trip_id','')<>''
    or w.world_state#>array['living_world_execution','journeys',p_character::text] is not null
    or coalesce(person->>'shared_home_at','')<>''
    or coalesce(person->>'living_world_home_rest','')<>''
    or coalesce(person->>'living_world_home_egress','')<>''
    or coalesce(person->>'living_world_vacation_id','')<>'' then return null; end if;

 -- Recheck arrival against the same server instant and locked clock. A
 -- two-hour map pin or an observation from before a skip cannot close a plan.
 clk:=w.world_state->'city_clock';
 seen_ms:=floor(extract(epoch from (person->>'public_location_at')::timestamptz)*1000);
 if seen_ms>p_real_ms then return null; end if;
 if clk is null then
  if p_city_ms<>p_real_ms then return null; end if;
  seen_city:=seen_ms;
 else
  if (coalesce(clk->>'paused','false')='false' and coalesce(clk->>'manualPause','false')='false'
      and (clk->>'rate')::int in (4,8,10,12) and (clk->>'realAnchorMs')::bigint<=seen_ms
      and ((clk->>'revision')::bigint<=coalesce((w.world_state->>'city_clock_processed_revision')::bigint,0)
           or clk->>'revision'=w.world_state->>'city_clock_operational_revision')
      and p_city_ms=(clk->>'cityAnchorMs')::bigint+(p_real_ms-(clk->>'realAnchorMs')::bigint)*(clk->>'rate')::int
     ) is not true then return null; end if;
  seen_city:=p_city_ms-(p_real_ms-seen_ms)*(clk->>'rate')::int;
 end if;
 if (seen_city>=(invitation->>'createdAt')::bigint and seen_city>=(invitation->>'startsAt')::bigint-1800000)
    is not true then return null; end if;

 -- A live guest can wait longer than a map pin is fresh. Check the original
 -- arrival and the invitation's last live check against the locked world.
 if p_real_ms-seen_ms>900000 then
  waiting:=invitation->'waiting';
  if clk is null or (waiting @> jsonb_build_object('worldId',p_world,'characterId',p_character,
      'invitationId',p_invitation,'locationId',p_room,'arrivedAt',seen_ms,'revision',clk->'revision')
      and jsonb_typeof(waiting->'checkedAt')='number' and waiting->>'checkedAt' ~ '^[0-9]{1,16}$')
     is not true then return null; end if;
  checked_ms:=(waiting->>'checkedAt')::bigint;
  if checked_ms<seen_ms or checked_ms>p_real_ms or p_real_ms-checked_ms>900000
    or p_city_ms-(p_real_ms-checked_ms)*(clk->>'rate')::int<(invitation->>'startsAt')::bigint then return null; end if;
 end if;
 journal:=w.world_state#>'{living_world_execution,journal}';
 if journal is not null then
  if jsonb_typeof(journal)<>'array' or jsonb_array_length(journal)>128 then return null; end if;
  if exists(select from jsonb_array_elements(journal) e
    where e->>'actorId'=p_character::text and e->>'worldId'=p_world::text
      and e->>'type' in ('arrive','depart','cancel_journey')
      and (e->>'recordedAt' is null or (e->>'recordedAt')::timestamptz>(person->>'public_location_at')::timestamptz
        or ((e->>'recordedAt')::timestamptz=(person->>'public_location_at')::timestamptz
          and (e->>'type'<>'arrive' or e->>'locationId' is distinct from p_room or e->>'replayed'='true'))))
  then return null; end if;
 end if;

 -- Only a named public meeting can enter the participant's private memory.
 -- Keep the service API from #657 and never use scene directions as a fact.
 venue:=case p_room
  when 'cafe' then 'Кафе' when 'cafehall' then 'Кафе, основной зал'
  when 'cafewindow' then 'Кафе, столики у окна' when 'cafepatio' then 'Кафе, терраса'
  when 'restaurant' then 'Ресторан' when 'resthall' then 'Ресторан, основной зал'
  when 'restterrace' then 'Ресторан, терраса' when 'park' then 'Городской парк'
  when 'waterfront' then 'Набережная' when 'mall' then 'Торговый центр'
  when 'nightclub' then 'Ночной клуб' when 'clubvip' then 'Ночной клуб, VIP-зона'
  when 'stripclub' then 'Стрип-клуб 18+' when 'stripclubvip' then 'Стрип-клуб, VIP-зал 18+' end;
 select left(c.name,80) into actor_name from public.characters c where c.id=p_character;
 receipt:='city-player-meeting:'||p_world::text||':'||p_invitation::text;
 if venue is null or actor_name is null or exists(select from public.bot_world_events where event_key=receipt)
  then return null; end if;

 s:=pg_catalog.gen_random_uuid();
 insert into public.stories(id,world_id,chat_id,title,scene,adult_mode,profanity_level,adult_scene_style)
  values(s,p_world,p_chat,p_title,p_scene,p_adult,case when p_adult then 'moderate' end,case when p_adult then 'auto' end)
  returning to_jsonb(stories) into story;
 insert into public.story_characters(story_id,character_id,sort_order) values(s,p_character,0);
 insert into public.story_generation_modes(story_id,chat_id,mode) values(s,p_chat,'individual');
 insert into public.bot_world_events(world_id,source_story_id,event_key,event_type,occurred_at,description,participant_ids,known_by,importance)
  values(p_world,s,receipt,'city_meeting',to_timestamp(p_real_ms/1000.0),
    format('Макс и %s встретились по договорённости в «%s».',actor_name,venue),
    jsonb_build_array(p_character),jsonb_build_array(p_character),2);
 update public.bot_chat_state set active_story_id=s::text,updated_at=now() where chat_id=p_chat;
 if not found then raise exception 'City meeting focus not saved'; end if;
 world_next:=jsonb_set(w.world_state,array['city_player_invitations','items',invite_index::text],
    invitation||jsonb_build_object('status','met','storyId',s,'metAt',p_city_ms),false);
 -- Focus freezes the current fictional instant; manual pause remains intact.
 if clk is null then
  world_next:=world_next||jsonb_build_object('city_clock',
   jsonb_build_object('realAnchorMs',p_real_ms,'cityAnchorMs',p_city_ms,'rate',4,'revision',0,'paused',true),
   'city_clock_checkpoint_ms',least(p_real_ms,extract(epoch from w.last_simulated_at)*1000)::bigint,'city_clock_processed_revision',0);
 elsif clk->'paused' is distinct from 'true'::jsonb then
  world_next:=jsonb_set(world_next,'{city_clock}',clk||
    jsonb_build_object('realAnchorMs',p_real_ms,'cityAnchorMs',p_city_ms,'paused',true),false);
 end if;
 update public.bot_world_states set world_state=world_next,updated_at=greatest(clock_timestamp(),w.updated_at+interval '1 millisecond') where world_id=p_world;
 if not found then raise exception 'City meeting checkpoint not saved'; end if;
 return story;
end
$$;
revoke all on function public.city_open_player_meeting(uuid,text,uuid,uuid,text,timestamptz,timestamptz,bigint,bigint,text,text,boolean) from public,anon,authenticated;
grant execute on function public.city_open_player_meeting(uuid,text,uuid,uuid,text,timestamptz,timestamptz,bigint,bigint,text,text,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
