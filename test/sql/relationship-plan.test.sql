INSERT INTO public.messages VALUES(1,'10000000-0000-0000-0000-000000000001','user');
INSERT INTO public.story_characters VALUES
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');
INSERT INTO public.character_relationships(character_id,target_character_id,trust,trust_manual) VALUES('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',77,true);
INSERT INTO public.story_relationship_plans(turn_id,kind,changes) VALUES
(1,'pair','[{"character_id":"00000000-0000-0000-0000-000000000001","target_character_id":"00000000-0000-0000-0000-000000000002","trust":5,"affection":3}]'),
(1,'player','[{"character_id":"00000000-0000-0000-0000-000000000001","trust":4}]');
CREATE FUNCTION public.test_fail_plan_marker() RETURNS trigger LANGUAGE plpgsql AS $test$
BEGIN
 IF current_setting('test.fail_marker',true)='yes' THEN RAISE EXCEPTION 'injected marker failure'; END IF;
 RETURN NEW;
END;
$test$;
CREATE TRIGGER test_fail_plan_marker BEFORE UPDATE ON public.story_relationship_plans FOR EACH ROW EXECUTE FUNCTION public.test_fail_plan_marker();
SET ROLE service_role;
DO $test$
DECLARE
 a uuid:='00000000-0000-0000-0000-000000000001';
 b uuid:='00000000-0000-0000-0000-000000000002';
 k text:=a::text||':'||b::text;
 r jsonb;
BEGIN
 PERFORM set_config('test.fail_marker','yes',true);
 BEGIN
  PERFORM public.apply_story_relationship_change(1,'pair',k);
  RAISE EXCEPTION 'missing failure';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'injected marker failure' THEN RAISE; END IF; END;
 PERFORM set_config('test.fail_marker','no',true);
 IF (SELECT affection FROM public.character_relationships WHERE character_id=a AND target_character_id=b)<>0 OR cardinality((SELECT applied_keys FROM public.story_relationship_plans WHERE turn_id=1 AND kind='pair'))<>0 THEN RAISE EXCEPTION 'partial relationship persisted'; END IF;
 r:=public.apply_story_relationship_change(1,'pair',k);
 IF r->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'relationship failed'; END IF;
 IF (SELECT trust FROM public.character_relationships WHERE character_id=a AND target_character_id=b)<>77 OR (SELECT affection FROM public.character_relationships WHERE character_id=a AND target_character_id=b)<>3 THEN RAISE EXCEPTION 'manual metric or delta incorrect'; END IF;
 UPDATE public.character_relationships SET history=repeat('x',2000) WHERE character_id=a AND target_character_id=b;
 r:=public.apply_story_relationship_change(1,'pair',k);
 IF r->>'replayed' IS DISTINCT FROM 'true' OR (SELECT affection FROM public.character_relationships WHERE character_id=a AND target_character_id=b)<>3 THEN RAISE EXCEPTION 'duplicate after truncated history'; END IF;
 r:=public.apply_story_relationship_change(1,'player',a::text,123);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT trust FROM public.character_user_relationships WHERE character_id=a AND telegram_user_id=123)<>54 THEN RAISE EXCEPTION 'player update failed'; END IF;
 r:=public.apply_story_relationship_change(1,'player',a::text,123);
 IF r->>'replayed' IS DISTINCT FROM 'true' OR (SELECT trust FROM public.character_user_relationships WHERE character_id=a AND telegram_user_id=123)<>54 THEN RAISE EXCEPTION 'player replay failed'; END IF;
END;
$test$;
RESET ROLE;
DO $test$ BEGIN
 IF has_function_privilege('anon','public.apply_story_relationship_change(bigint,text,text,bigint)','EXECUTE') OR has_function_privilege('authenticated','public.apply_story_relationship_change(bigint,text,text,bigint)','EXECUTE') THEN RAISE EXCEPTION 'RPC exposed'; END IF;
END; $test$;
