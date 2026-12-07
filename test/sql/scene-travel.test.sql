-- Synthetic data only. Executed on a disposable PostgreSQL instance.
INSERT INTO public.characters VALUES
 ('00000000-0000-0000-0000-000000000001','Test A','30'),
 ('00000000-0000-0000-0000-000000000002','Test B','31');
INSERT INTO public.stories VALUES
 ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000004','100',false);
INSERT INTO public.bot_chat_state VALUES ('100','00000000-0000-0000-0000-000000000003');
INSERT INTO public.story_characters SELECT '00000000-0000-0000-0000-000000000003',id FROM public.characters;
INSERT INTO public.city_world_residents SELECT '00000000-0000-0000-0000-000000000004',id FROM public.characters;
INSERT INTO public.messages(story_id,role,content) VALUES ('00000000-0000-0000-0000-000000000003','user','Synthetic previous message');
INSERT INTO public.bot_city_positions(world_id,location_id) VALUES ('00000000-0000-0000-0000-000000000004','cafe');
INSERT INTO public.bot_world_states(world_id,world_state)
 SELECT '00000000-0000-0000-0000-000000000004',jsonb_build_object('per_character',jsonb_object_agg(id::text,jsonb_build_object('public_location_id','cafe','public_location_at',now(),'unrelated','preserve')),'unrelated','preserve') FROM public.characters;
DO $$
BEGIN
 IF has_function_privilege('anon','public.commit_scene_travel(text,uuid,uuid,bigint,timestamptz,text,text,text,uuid[])','execute')
 OR has_function_privilege('authenticated','public.commit_scene_travel(text,uuid,uuid,bigint,timestamptz,text,text,text,uuid[])','execute')
 OR NOT has_function_privilege('service_role','public.commit_scene_travel(text,uuid,uuid,bigint,timestamptz,text,text,text,uuid[])','execute') THEN
 RAISE EXCEPTION 'Unexpected grants'; END IF;
END $$;
CREATE FUNCTION public.test_scene_call(p_chat text DEFAULT '100',p_cursor bigint DEFAULT 1,p_ids uuid[] DEFAULT ARRAY['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002']::uuid[],p_stale boolean DEFAULT false) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER AS $$
 SELECT public.commit_scene_travel(p_chat,'00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003',p_cursor,
 updated_at-CASE WHEN p_stale THEN interval '1 second' ELSE interval '0 seconds' END,'cafe','center','City center',p_ids) FROM public.bot_world_states;
$$;
SET ROLE service_role;
DO $$
DECLARE v jsonb; old_state jsonb;
BEGIN
 SELECT world_state INTO old_state FROM public.bot_world_states;
 v:=public.test_scene_call(p_chat=>'999'); IF v->>'reason'<>'story_changed' THEN RAISE EXCEPTION 'Wrong chat accepted: %',v; END IF;
 v:=public.test_scene_call(p_cursor=>999); IF v->>'reason'<>'history_changed' THEN RAISE EXCEPTION 'Stale cursor accepted: %',v; END IF;
 v:=public.test_scene_call(p_ids=>ARRAY['00000000-0000-0000-0000-000000000001']::uuid[]); IF v->>'reason'<>'participants_changed' THEN RAISE EXCEPTION 'Partial confirmation accepted: %',v; END IF;
 v:=public.test_scene_call(p_stale=>true); IF v->>'reason'<>'world_changed' THEN RAISE EXCEPTION 'Stale snapshot accepted: %',v; END IF;
 IF (SELECT world_state FROM public.bot_world_states) IS DISTINCT FROM old_state OR (SELECT count(*) FROM public.messages)<>1 OR (SELECT location_id FROM public.bot_city_positions)<>'cafe' THEN RAISE EXCEPTION 'Rejected operation changed data'; END IF;
END $$;
RESET ROLE;
-- Inject a failure after the history insert and player-position update.
CREATE FUNCTION public.test_fail_world_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic write failure'; END $$;
CREATE TRIGGER test_fail BEFORE UPDATE ON public.bot_world_states FOR EACH ROW EXECUTE FUNCTION public.test_fail_world_update();
SET ROLE service_role;
DO $$
DECLARE old_state jsonb;
BEGIN
 SELECT world_state INTO old_state FROM public.bot_world_states;
 BEGIN
  PERFORM public.test_scene_call();
  RAISE EXCEPTION 'Expected injected failure';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'synthetic write failure' THEN RAISE; END IF; END;
 IF (SELECT world_state FROM public.bot_world_states) IS DISTINCT FROM old_state OR (SELECT count(*) FROM public.messages)<>1 OR (SELECT location_id FROM public.bot_city_positions)<>'cafe' THEN RAISE EXCEPTION 'Partial commit after failure'; END IF;
END $$;
RESET ROLE;
DROP TRIGGER test_fail ON public.bot_world_states;
SET ROLE service_role;
DO $$
DECLARE v jsonb;
BEGIN
 v:=public.test_scene_call();
 IF v->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Expected successful move: %',v; END IF;
 IF (SELECT location_id FROM public.bot_city_positions)<>'center' OR (SELECT count(*) FROM public.messages)<>2 OR
 (SELECT count(*) FROM public.stories)<>1 OR (SELECT count(*) FROM public.story_characters)<>2 THEN RAISE EXCEPTION 'Incorrect committed state'; END IF;
 IF EXISTS (SELECT 1 FROM public.bot_world_states w CROSS JOIN LATERAL jsonb_each(w.world_state->'per_character') p WHERE p.value->>'public_location_id' IS DISTINCT FROM 'center' OR p.value->>'unrelated' IS DISTINCT FROM 'preserve') THEN RAISE EXCEPTION 'Incorrect participant state'; END IF;
 IF (SELECT world_state->>'unrelated' FROM public.bot_world_states) IS DISTINCT FROM 'preserve' THEN RAISE EXCEPTION 'Unrelated state lost'; END IF;
 v:=public.test_scene_call(); IF v->>'ok' IS DISTINCT FROM 'false' OR (SELECT count(*) FROM public.messages)<>2 THEN RAISE EXCEPTION 'Duplicate move accepted'; END IF;
END $$;
RESET ROLE;
SELECT 'Scene travel integration assertions passed' AS result;
