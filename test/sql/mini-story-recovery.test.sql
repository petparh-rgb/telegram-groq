INSERT INTO public.story_characters VALUES
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
CREATE FUNCTION public.test_fail_reply() RETURNS trigger LANGUAGE plpgsql AS $test$
BEGIN
 IF current_setting('test.fail_reply',true)='yes' AND NEW.content='second' THEN RAISE EXCEPTION 'injected second reply failure'; END IF;
 RETURN NEW;
END;
$test$;
CREATE TRIGGER test_fail_reply BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.test_fail_reply();
SET ROLE service_role;
DO $test$
DECLARE
 s uuid:='10000000-0000-0000-0000-000000000001';
 a uuid:='00000000-0000-0000-0000-000000000001';
 b uuid:='00000000-0000-0000-0000-000000000002';
 t bigint;
 items jsonb;
 r jsonb;
BEGIN
 INSERT INTO public.messages(story_id,role,content,mini_story_turn) VALUES(s,'user','original',true) RETURNING id INTO t;
 BEGIN
  INSERT INTO public.messages(story_id,role,content,mini_story_turn) VALUES(s,'user','duplicate',true);
  RAISE EXCEPTION 'duplicate pending turn accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 items:=jsonb_build_array(jsonb_build_object('character_id',a,'content','first'),jsonb_build_object('character_id',b,'content','second'));
 PERFORM set_config('test.fail_reply','yes',true);
 BEGIN
  PERFORM public.save_mini_group_scene(t,s,items);
  RAISE EXCEPTION 'missing injected failure';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'injected second reply failure' THEN RAISE; END IF; END;
 PERFORM set_config('test.fail_reply','no',true);
 IF EXISTS(SELECT 1 FROM public.messages WHERE mini_reply_to_turn_id=t) OR (SELECT turn_responder_ids FROM public.messages WHERE id=t) IS NOT NULL THEN RAISE EXCEPTION 'partial group commit'; END IF;
 r:=public.save_mini_group_scene(t,s,items);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.messages WHERE mini_reply_to_turn_id=t)<>2 OR (SELECT turn_responder_ids FROM public.messages WHERE id=t)<>to_jsonb(ARRAY[a,b]) THEN RAISE EXCEPTION 'group save failed'; END IF;
 r:=public.save_mini_group_scene(t,s,items);
 IF r->>'replayed' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.messages WHERE mini_reply_to_turn_id=t)<>2 THEN RAISE EXCEPTION 'duplicate group replay'; END IF;
 BEGIN
  PERFORM public.save_mini_group_scene(t,s,jsonb_build_array(jsonb_build_object('character_id',a,'content','changed')));
  RAISE EXCEPTION 'conflicting replay accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Conflicting group replay' THEN RAISE; END IF; END;
 BEGIN
  INSERT INTO public.messages(story_id,character_id,role,content,mini_reply_to_turn_id) VALUES(s,a,'assistant','duplicate',t);
  RAISE EXCEPTION 'duplicate reply accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 UPDATE public.messages SET processed_at=now() WHERE id=t;
 INSERT INTO public.messages(story_id,role,content,mini_story_turn) VALUES(s,'user','next',true);
END;
$test$;
RESET ROLE;
DO $test$ BEGIN
 IF has_function_privilege('anon','public.save_mini_group_scene(bigint,uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.save_mini_group_scene(bigint,uuid,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'RPC exposed'; END IF;
END; $test$;
