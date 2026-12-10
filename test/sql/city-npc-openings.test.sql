insert into public.bot_worlds values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into public.bot_world_accounts values(111,'11111111-1111-4111-8111-111111111111'),(222,'22222222-2222-4222-8222-222222222222');
insert into public.bot_chat_state(chat_id) values('111'),('222');
insert into public.characters values('33333333-3333-4333-8333-333333333333','Sofia','27');
insert into public.city_world_residents values('11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333');
insert into public.bot_world_states values('11111111-1111-4111-8111-111111111111','2026-12-10 04:00+00');
insert into public.bot_city_positions values('11111111-1111-4111-8111-111111111111','cafe','2026-12-10 03:00+00');
do $$
declare
 w uuid:='11111111-1111-4111-8111-111111111111';
 a uuid:='33333333-3333-4333-8333-333333333333';
 start_at timestamptz:='2026-12-10 03:00+00'; state_at timestamptz:='2026-12-10 04:00+00';
 first_result jsonb;
begin
 if has_function_privilege('anon','public.city_record_npc_opening(uuid,text,text,timestamptz,timestamptz,uuid,text,text,text,text)','EXECUTE') then raise exception 'anon can write a story'; end if;
 if public.city_record_npc_opening(w,'222','cafe',start_at,state_at,a,repeat('b',64),'Title','Scene','Hi') is not null then raise exception 'foreign account wrote story'; end if;
 if public.city_record_npc_opening(w,'111','center',start_at,state_at,a,repeat('b',64),'Title','Scene','Hi') is not null then raise exception 'wrong position wrote story'; end if;
 first_result:=public.city_record_npc_opening(w,'111','cafe',start_at,state_at,a,repeat('a',64),'Title','Scene','Hi Max');
 if first_result->>'lastId' is null or first_result->>'storyId' is null then raise exception 'write not confirmed'; end if;
 if public.city_record_npc_opening(w,'111','cafe',start_at,state_at,a,repeat('a',64),'Title','Scene','Repeat') is not null then raise exception 'duplicate wrote story'; end if;
 if (select count(*) from public.stories)<>1 or (select count(*) from public.messages where role='assistant' and content='Hi Max')<>1
  or exists(select 1 from public.messages where role='user') or exists(select 1 from public.bot_chat_state where active_story_id is not null)
  or (select count(*) from public.story_generation_modes where mode='individual')<>1 then raise exception 'invalid recorded opening'; end if;
 update public.bot_chat_state set active_story_id=first_result->>'storyId' where chat_id='111';
 if public.city_record_npc_opening(w,'111','cafe',start_at,state_at,a,repeat('b',64),'Title','Scene','Hi') is not null then raise exception 'active story not protected'; end if;
end $$;
