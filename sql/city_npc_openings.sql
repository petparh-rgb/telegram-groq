begin;
set local lock_timeout = '4s';

create table public.bot_city_npc_openings (
 world_id uuid not null references public.bot_worlds(id) on delete cascade,
 event_key text not null check (event_key ~ '^[0-9a-f]{64}$'),
 story_id uuid references public.stories(id) on delete set null,
 created_at timestamptz not null default now(), primary key(world_id,event_key)
);
alter table public.bot_city_npc_openings enable row level security;
revoke all on public.bot_city_npc_openings from public,anon,authenticated;
grant select on public.bot_city_npc_openings to service_role;

create function public.city_record_npc_opening(
 p_world uuid,p_chat text,p_room text,p_player_at timestamptz,p_world_at timestamptz,
 p_character uuid,p_event text,p_title text,p_scene text,p_line text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare s uuid := pg_catalog.gen_random_uuid(); m bigint; reserved text; current_story text;
begin
 if p_chat is null or p_chat !~ '^[-0-9]{1,30}$' or p_event is null or p_event !~ '^[0-9a-f]{64}$'
  or p_line is null or length(btrim(p_line)) not between 1 and 200
  or p_title is null or length(p_title) not between 1 and 200
  or p_scene is null or length(p_scene) not between 1 and 1000 then return null; end if;

 -- The server already holds chat + city + world leases. Compare both actual
 -- snapshots, refuse cross-world calls and do not activate the saved story.
 if not exists(select 1 from public.bot_world_accounts where world_id=p_world and telegram_user_id::text=p_chat) then return null; end if;
 select active_story_id into current_story from public.bot_chat_state where chat_id=p_chat for update;
 if not found or current_story is not null then return null; end if;
 perform 1 from public.bot_city_positions where world_id=p_world and location_id=p_room and updated_at=p_player_at for update;
 if not found then return null; end if;
 perform 1 from public.bot_world_states where world_id=p_world and updated_at=p_world_at for update;
 if not found or not exists(select 1 from public.city_world_residents where world_id=p_world and character_id=p_character) then return null; end if;

 insert into public.bot_city_npc_openings(world_id,event_key) values(p_world,p_event) on conflict do nothing returning event_key into reserved;
 if reserved is null then return null; end if;
 insert into public.stories(id,world_id,chat_id,title,scene,adult_mode) values(s,p_world,p_chat,p_title,p_scene,false);
 insert into public.story_characters(story_id,character_id,sort_order) values(s,p_character,0);
 insert into public.story_generation_modes(story_id,chat_id,mode) values(s,p_chat,'individual');
 insert into public.messages(story_id,character_id,role,content) values(s,p_character,'assistant',p_line) returning id into m;
 update public.bot_city_npc_openings set story_id=s where world_id=p_world and event_key=p_event;
 return jsonb_build_object('storyId',s,'lastId',m::text);
end
$$;
revoke all on function public.city_record_npc_opening(uuid,text,text,timestamptz,timestamptz,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.city_record_npc_opening(uuid,text,text,timestamptz,timestamptz,uuid,text,text,text,text) to service_role;
commit;
