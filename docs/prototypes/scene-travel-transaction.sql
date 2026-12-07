-- PROPOSED RPC, NOT A DEPLOYED MIGRATION.
-- Apply only after disposable PostgreSQL integration tests and security review.
-- The service must hold the shared chat, city and world-state leases and
-- validate the route against the current city clock using prepareSceneTravelCommit.
begin;
create or replace function public.commit_scene_travel(
 p_chat_id text,p_world_id uuid,p_story_id uuid,p_last_id bigint,
 p_expected_world_updated_at timestamptz,p_from text,p_to text,p_to_name text,
 p_confirmed_ids uuid[]
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 v_state jsonb; v_updated timestamptz; v_member uuid; v_person jsonb;
 v_current text; v_members uuid[]; v_cursor bigint;
 v_at timestamptz := clock_timestamp(); v_iso text;
 v_message_id bigint; v_event jsonb;
begin
 if p_chat_id is null or p_world_id is null or p_story_id is null or p_last_id is null
 or p_expected_world_updated_at is null or p_from is null or p_to is null or p_from=p_to
 or p_from !~ '^[a-z]{1,40}$' or p_to !~ '^[a-z]{1,40}$'
 or p_to_name is null or length(p_to_name) not between 1 and 120
 or coalesce(cardinality(p_confirmed_ids),0) not between 1 and 10 then
  return jsonb_build_object('ok',false,'reason','invalid_request');
 end if;
 -- All rows are scoped and locked. The service-only caller owns route validation.
 perform 1 from public.bot_chat_state where chat_id=p_chat_id and active_story_id=p_story_id::text for update;
 if not found then return jsonb_build_object('ok',false,'reason','story_changed'); end if;
 perform 1 from public.stories where id=p_story_id and world_id=p_world_id and chat_id=p_chat_id and adult_mode=false for update;
 if not found then return jsonb_build_object('ok',false,'reason','story_changed'); end if;
 select array_agg(character_id order by character_id) into v_members from public.story_characters where story_id=p_story_id;
 if v_members is null or v_members is distinct from (select array_agg(x order by x) from unnest(p_confirmed_ids) x) then
  return jsonb_build_object('ok',false,'reason','participants_changed');
 end if;
 select id into v_cursor from public.messages where story_id=p_story_id order by created_at desc,id desc limit 1;
 if v_cursor is distinct from p_last_id then return jsonb_build_object('ok',false,'reason','history_changed'); end if;
 if exists(select 1 from public.messages where story_id=p_story_id and mini_story_turn and processed_at is null)
 or exists(select 1 from public.calls where chat_id::text=p_chat_id and status in ('active','held','ringing'))
 or exists(select 1 from public.bot_city_cars where world_id=p_world_id and status<>'parked') then
  return jsonb_build_object('ok',false,'reason','occupied');
 end if;
 select location_id into v_current from public.bot_city_positions where world_id=p_world_id for update;
 if v_current is distinct from p_from then return jsonb_build_object('ok',false,'reason','position_changed'); end if;
 select world_state,updated_at into v_state,v_updated from public.bot_world_states where world_id=p_world_id for update;
 if v_state is null or v_updated is distinct from p_expected_world_updated_at or
 coalesce(v_state->'pending_incoming_call','null'::jsonb)<>'null'::jsonb or
 coalesce((v_state->'city_clock'->>'revision')::bigint,0)>coalesce((v_state->>'city_clock_processed_revision')::bigint,0) then
  return jsonb_build_object('ok',false,'reason','world_changed');
 end if;
 -- Validate every member before any updates. No arbitrary JSON patch from caller.
 foreach v_member in array v_members loop
  if not exists(select 1 from public.city_world_residents where world_id=p_world_id and character_id=v_member) then
   return jsonb_build_object('ok',false,'reason','roster_changed');
  end if;
  v_person:=v_state->'per_character'->v_member::text;
  if v_person is null or v_person->>'public_location_id' is distinct from p_from
   or nullif(v_person->>'public_location_at','') is null
   or (v_person->>'public_location_at')::timestamptz not between v_at-interval '2 hours' and v_at
   or nullif(v_person->>'private_zone_id','') is not null or nullif(v_person->>'shared_home_at','') is not null
   or nullif(v_person->>'living_world_trip_id','') is not null
   or coalesce(v_state->'living_world_execution'->'journeys','{}'::jsonb) ? v_member::text then
   return jsonb_build_object('ok',false,'reason','presence_changed');
  end if;
 end loop;
 v_iso:=to_char(v_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 foreach v_member in array v_members loop
  v_person:=v_state->'per_character'->v_member::text;
  v_person:=v_person||jsonb_build_object('location',p_to_name,'public_location_id',p_to,'public_location_at',v_iso,
   'living_world_last_public_position',jsonb_build_object('locationId',p_to,'observedAt',v_iso),'public_movement',null);
  v_state:=jsonb_set(v_state,array['per_character',v_member::text],v_person,false);
 end loop;
 -- The user explicitly confirms this fictional scene transition. Record that
 -- confirmation, not fabricated character dialogue or acceptance.
 insert into public.messages(story_id,role,content,created_at,processed_at)
 values(p_story_id,'user','[Подтверждённый пользователем переход сцены] Новая локация: '||p_to_name||'. Продолжаем текущую историю в этой локации.',v_at,v_at)
 returning id into v_message_id;
 v_event:=jsonb_build_object('storyId',p_story_id,'from',p_from,'to',p_to,'participantIds',to_jsonb(v_members),
  'recordedAt',v_iso,'messageId',v_message_id::text,'source','author_confirmed');
 v_state:=jsonb_set(v_state,'{living_world_last_scene_travel}',v_event,true);
 update public.bot_city_positions set location_id=p_to,updated_at=v_at where world_id=p_world_id;
 update public.bot_world_states set world_state=v_state,updated_at=v_at where world_id=p_world_id;
 return jsonb_build_object('ok',true,'storyId',p_story_id,'messageId',v_message_id::text,'locationId',p_to);
end;
$$;
revoke all on function public.commit_scene_travel(text,uuid,uuid,bigint,timestamptz,text,text,text,uuid[]) from public,anon,authenticated;
grant execute on function public.commit_scene_travel(text,uuid,uuid,bigint,timestamptz,text,text,text,uuid[]) to service_role;
commit;
