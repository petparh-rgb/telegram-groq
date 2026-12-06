BEGIN;
ALTER TABLE public.messages ADD COLUMN mini_story_turn boolean NOT NULL DEFAULT false,
  ADD COLUMN mini_reply_to_turn_id bigint REFERENCES public.messages(id) ON DELETE CASCADE;
ALTER TABLE public.messages ADD CONSTRAINT mini_story_turn_role CHECK (NOT mini_story_turn OR (role='user' AND mini_reply_to_turn_id IS NULL)),
  ADD CONSTRAINT mini_story_reply_role CHECK (mini_reply_to_turn_id IS NULL OR (role='assistant' AND character_id IS NOT NULL AND NOT mini_story_turn));
CREATE UNIQUE INDEX messages_mini_story_reply_unique ON public.messages(mini_reply_to_turn_id,character_id) WHERE mini_reply_to_turn_id IS NOT NULL;
CREATE UNIQUE INDEX messages_mini_story_pending_unique ON public.messages(story_id) WHERE mini_story_turn AND processed_at IS NULL;
-- Persist an entire verified group scene and its exact contributor list
-- in one transaction. An interrupted HTTP response cannot leave half a scene.
CREATE FUNCTION public.save_mini_group_scene(p_turn_id bigint,p_story_id uuid,p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $scene$
DECLARE
 v_turn public.messages%ROWTYPE;
 v_item jsonb;
 v_character uuid;
 v_ids uuid[]:='{}';
 v_count integer;
 v_existing integer;
BEGIN
 SELECT * INTO v_turn FROM public.messages WHERE id=p_turn_id AND story_id=p_story_id AND mini_story_turn AND role='user' FOR UPDATE;
 IF NOT FOUND OR v_turn.processed_at IS NOT NULL THEN RAISE EXCEPTION 'Invalid pending group turn'; END IF;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Invalid group scene'; END IF;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
   v_character:=(v_item->>'character_id')::uuid;
   IF v_character IS NULL OR v_character=ANY(v_ids) OR coalesce(btrim(v_item->>'content'),'')='' OR length(v_item->>'content')>16000 OR NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=p_story_id AND character_id=v_character) THEN RAISE EXCEPTION 'Invalid contribution'; END IF;
   v_ids:=array_append(v_ids,v_character);
 END LOOP;
 SELECT count(*) INTO v_existing FROM public.messages WHERE mini_reply_to_turn_id=p_turn_id;
 IF v_existing>0 THEN
   IF v_existing<>cardinality(v_ids) OR EXISTS(SELECT 1 FROM public.messages m WHERE m.mini_reply_to_turn_id=p_turn_id AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) i WHERE (i->>'character_id')::uuid=m.character_id AND i->>'content'=m.content)) THEN RAISE EXCEPTION 'Conflicting group replay'; END IF;
   RETURN jsonb_build_object('ok',true,'replayed',true);
 END IF;
 UPDATE public.messages SET turn_responder_ids=to_jsonb(v_ids),turn_generation_mode='group' WHERE id=p_turn_id;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
   INSERT INTO public.messages(story_id,character_id,role,content,mini_reply_to_turn_id)
   VALUES(p_story_id,(v_item->>'character_id')::uuid,'assistant',v_item->>'content',p_turn_id);
 END LOOP;
 RETURN jsonb_build_object('ok',true,'replayed',false);
END;
$scene$;
REVOKE ALL ON FUNCTION public.save_mini_group_scene(bigint,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_mini_group_scene(bigint,uuid,jsonb) TO service_role;
COMMIT;
