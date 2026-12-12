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
 or exists(select from public.story_generation_modes) or exists(select from public.bot_chat_state where active_story_id is not null)
 or (select world_state#>>'{city_player_invitations,items,0,status}' from public.bot_world_states)<>'accepted'
 then raise exception 'partial meeting commit'; end if;
end $$;
reset role;
drop trigger test_fail_final_meeting_write on public.bot_world_states;
