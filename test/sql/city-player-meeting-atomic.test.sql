-- Isolated PostgreSQL only.
create function public.test_open_meeting(p_chat text default '111',p_world_at timestamptz default '2026-12-10 14:00:00+00')
returns jsonb language sql as $$
 select public.city_open_player_meeting('11111111-1111-4111-8111-111111111111',p_chat,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'cafe','2026-12-10 14:00:00+00',p_world_at,1796911200000,1796911200000,'Встреча','Макс и Алина встретились.',false);
$$;
revoke all on function public.test_open_meeting(text,timestamptz) from public;
grant execute on function public.test_open_meeting(text,timestamptz) to service_role;

do $$
begin
 if has_function_privilege('anon','public.city_open_player_meeting(uuid,text,uuid,uuid,text,timestamptz,timestamptz,bigint,bigint,text,text,boolean)','execute')
 or has_function_privilege('authenticated','public.city_open_player_meeting(uuid,text,uuid,uuid,text,timestamptz,timestamptz,bigint,bigint,text,text,boolean)','execute')
 then raise exception 'function is not service only'; end if;
end $$;

create function public.test_fail_final_meeting_write() returns trigger language plpgsql as $$
begin raise exception 'controlled checkpoint failure' using errcode='P0002'; end $$;
create trigger test_fail_final_meeting_write before update on public.bot_world_states for each row execute function public.test_fail_final_meeting_write();

set role service_role;
do $$
begin
 if public.test_open_meeting('222') is not null or public.test_open_meeting('111','2026-12-10 14:00:01+00') is not null then
  raise exception 'wrong owner or stale snapshot was accepted'; end if;
 begin
  perform public.test_open_meeting();
  raise exception 'controlled failure did not fire';
 exception when no_data_found then null;
 end;
 if exists(select from public.stories) or exists(select from public.story_characters)
 or exists(select from public.bot_world_events)
 or exists(select from public.story_generation_modes) or exists(select from public.bot_chat_state where active_story_id is not null)
 or (select world_state#>>'{city_player_invitations,items,0,status}' from public.bot_world_states)<>'accepted'
 then raise exception 'partial meeting commit'; end if;
end $$;
reset role;
drop trigger test_fail_final_meeting_write on public.bot_world_states;

-- Stale map observations, manual pause, clock replay and older player
-- positions must not reserve a scene or publish any meeting memory.
set role service_role;
do $$
declare state jsonb; position_path text[]:='{per_character,aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa,public_location_at}';
begin
 select world_state into state from public.bot_world_states;
 update public.bot_world_states set world_state=jsonb_set(state,position_path,to_jsonb('2026-12-10T12:10:00Z'::text));
 if public.test_open_meeting() is not null then raise exception 'stale presence accepted'; end if;
 update public.bot_world_states set world_state=jsonb_set(state,'{city_clock,paused}','true');
 if public.test_open_meeting() is not null then raise exception 'paused meeting accepted'; end if;
 update public.bot_world_states set world_state=jsonb_set(state,'{city_clock,revision}','1');
 if public.test_open_meeting() is not null then raise exception 'unprocessed skip accepted'; end if;
 update public.bot_world_states set world_state=state;
 update public.bot_city_positions set updated_at=updated_at+interval '1 second';
 if public.test_open_meeting() is not null then raise exception 'stale player position accepted'; end if;
 update public.bot_city_positions set updated_at=updated_at-interval '1 second';
 if exists(select from public.stories) or exists(select from public.bot_world_events) then raise exception 'invalid meeting stored'; end if;
end $$;
reset role;

-- Only the original world and plan may carry the private recovery data.
begin;
set local role service_role;
do $$
declare
 w uuid:='11111111-1111-4111-8111-111111111111';
 metadata jsonb:=jsonb_build_object('version',1,'plan_id',repeat('a',32),'city_ms',1796911200000,
  'observed_city_at','2026-12-10T14:00:00Z','impressions',jsonb_build_array(
    jsonb_build_object('actor_id','a','target_id','b','impression','positive')));
begin
 insert into public.bot_world_events(world_id,event_key,event_type,participant_ids,known_by,description,city_meeting)
 values(w,'lw-public-dialogue:'||w||':'||repeat('a',32),'offscreen','["a","b"]','["a","b"]','Conversation',metadata);
 begin
  insert into public.bot_world_events(world_id,event_key,event_type,participant_ids,known_by,description,city_meeting)
  values(w,'lw-public-activity:'||w||':'||repeat('b',32),'offscreen','["a","b"]','["a","b"]','Activity',metadata);
  raise exception 'Accepted effects for another plan';
 exception when check_violation then null;
 end;
end $$;
rollback;
