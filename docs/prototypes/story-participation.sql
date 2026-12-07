-- PROTOTYPE ONLY: do not apply to a live database until all roster writers/readers
-- and archival projections are integrated. Current story_characters stays the
-- active roster; this table preserves historical participation separately.
BEGIN;
CREATE TABLE public.story_participation_intervals (
  interval_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  joined_message_id bigint REFERENCES public.messages(id) ON DELETE RESTRICT,
  left_message_id bigint REFERENCES public.messages(id) ON DELETE RESTRICT,
  source text NOT NULL CHECK(source IN ('initial','invited','returned')),
  CHECK((source='initial')=(joined_message_id IS NULL)),
  CHECK(left_message_id IS NULL OR joined_message_id IS NULL OR left_message_id>joined_message_id),
  UNIQUE(joined_message_id), UNIQUE(left_message_id)
);
CREATE UNIQUE INDEX story_participation_open_unique ON public.story_participation_intervals(story_id,character_id) WHERE left_message_id IS NULL;
CREATE UNIQUE INDEX story_participation_initial_unique ON public.story_participation_intervals(story_id,character_id) WHERE source='initial';
CREATE INDEX story_participation_history_idx ON public.story_participation_intervals(story_id,character_id,joined_message_id);
ALTER TABLE public.story_participation_intervals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.story_participation_intervals FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.story_participation_intervals TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.story_participation_intervals_interval_id_seq TO service_role;

-- Explicit, scoped initialization: use existing accepted invitation events
-- for confirmed lower bounds; do not infer missing departed participants.
-- A previously destructively edited story requires separate reconciliation.
CREATE FUNCTION public.bootstrap_story_participation(p_chat_id text,p_world_id uuid,p_story_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE v_count integer; v_active text;
BEGIN
 SELECT active_story_id INTO v_active FROM public.bot_chat_state WHERE chat_id=p_chat_id FOR UPDATE;
 IF v_active IS DISTINCT FROM p_story_id::text OR p_story_id IS NULL THEN RETURN jsonb_build_object('ok',false,'code','inactive_story'); END IF;
 PERFORM 1 FROM public.stories WHERE id=p_story_id AND world_id=p_world_id AND chat_id=p_chat_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_story'); END IF;
 IF EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=p_story_id) THEN RETURN jsonb_build_object('ok',false,'code','already_initialized'); END IF;
 SELECT count(*) INTO v_count FROM public.story_characters WHERE story_id=p_story_id;
 IF v_count NOT BETWEEN 1 AND 10 THEN RETURN jsonb_build_object('ok',false,'code','invalid_roster'); END IF;
 IF EXISTS(SELECT 1 FROM public.messages m WHERE m.story_id=p_story_id AND m.character_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.story_characters c WHERE c.story_id=p_story_id AND c.character_id=m.character_id))
 OR EXISTS(SELECT 1 FROM public.story_invitations i WHERE i.story_id=p_story_id AND i.status='accepted' AND (NOT EXISTS(SELECT 1 FROM public.story_characters c WHERE c.story_id=p_story_id AND c.character_id=i.character_id) OR NOT EXISTS(SELECT 1 FROM public.messages m WHERE m.id=i.event_message_id AND m.story_id=p_story_id))) THEN
 RETURN jsonb_build_object('ok',false,'code','historical_members_unresolved'); END IF;
 INSERT INTO public.story_participation_intervals(story_id,character_id,joined_message_id,source)
 SELECT c.story_id,c.character_id,i.event_message_id,CASE WHEN i.event_message_id IS NULL THEN 'initial' ELSE 'invited' END
 FROM public.story_characters c LEFT JOIN public.story_invitations i ON i.story_id=c.story_id AND i.character_id=c.character_id AND i.status='accepted'
 WHERE c.story_id=p_story_id;
 RETURN jsonb_build_object('ok',true,'participants',v_count);
END $$;
REVOKE ALL ON FUNCTION public.bootstrap_story_participation(text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_story_participation(text,uuid,uuid) TO service_role;

-- Only freshly created, empty ordinary stories may be initialized automatically.
-- Existing stories require explicit reconciliation; a missing history is not proof
-- that earlier destructive edits never happened.
CREATE FUNCTION public.bootstrap_new_story_participation(
 p_chat_id text,p_world_id uuid,p_story_id uuid,p_expected_ids uuid[]
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $
DECLARE v_active text; v_count integer; v_result jsonb;
BEGIN
 IF p_story_id IS NULL OR p_expected_ids IS NULL OR cardinality(p_expected_ids) NOT BETWEEN 1 AND 10
 OR array_position(p_expected_ids,NULL) IS NOT NULL OR (SELECT count(DISTINCT id) FROM unnest(p_expected_ids) AS id)<>cardinality(p_expected_ids) THEN
  RETURN jsonb_build_object('ok',false,'code','invalid_roster');
 END IF;
 SELECT active_story_id INTO v_active FROM public.bot_chat_state WHERE chat_id=p_chat_id FOR UPDATE;
 IF v_active IS DISTINCT FROM p_story_id::text THEN RETURN jsonb_build_object('ok',false,'code','inactive_story'); END IF;
 PERFORM 1 FROM public.stories WHERE id=p_story_id AND world_id=p_world_id AND chat_id=p_chat_id AND adult_mode=false FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_story'); END IF;
 IF EXISTS(SELECT 1 FROM public.messages WHERE story_id=p_story_id)
 OR EXISTS(SELECT 1 FROM public.story_invitations WHERE story_id=p_story_id) THEN
  RETURN jsonb_build_object('ok',false,'code','not_new_story');
 END IF;
 IF EXISTS(SELECT character_id FROM public.story_characters WHERE story_id=p_story_id EXCEPT SELECT unnest(p_expected_ids))
 OR EXISTS(SELECT unnest(p_expected_ids) EXCEPT SELECT character_id FROM public.story_characters WHERE story_id=p_story_id) THEN
  RETURN jsonb_build_object('ok',false,'code','roster_mismatch');
 END IF;
 v_count:=cardinality(p_expected_ids);
 IF EXISTS(SELECT 1 FROM public.characters WHERE id=ANY(p_expected_ids) AND
  (lower(btrim(name)) IN ('макс','max') OR NOT CASE WHEN coalesce(btrim(age),'') ~ '^[0-9]{1,3}

-- Service caller must hold chat/city/world locks and independently validate
-- ordinary scene eligibility, confirmed location, no call or pending turn.
-- This isolated prototype is NOT a complete production endpoint.
CREATE FUNCTION public.transition_story_participation(
 p_chat_id text,p_world_id uuid,p_story_id uuid,p_character_id uuid,p_action text,p_last_message_id bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE v_active text; v_cursor bigint; v_count integer; v_event bigint; v_interval bigint; v_name text; v_order integer;
BEGIN
 IF p_story_id IS NULL OR p_character_id IS NULL OR p_action IS NULL OR p_action NOT IN ('leave','return') OR p_last_message_id IS NULL THEN RETURN jsonb_build_object('ok',false,'code','invalid_request'); END IF;
 SELECT active_story_id INTO v_active FROM public.bot_chat_state WHERE chat_id=p_chat_id FOR UPDATE;
 IF v_active IS DISTINCT FROM p_story_id::text THEN RETURN jsonb_build_object('ok',false,'code','inactive_story'); END IF;
 PERFORM 1 FROM public.stories WHERE id=p_story_id AND world_id=p_world_id AND chat_id=p_chat_id AND adult_mode=false FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_story'); END IF;
 SELECT id INTO v_cursor FROM public.messages WHERE story_id=p_story_id ORDER BY created_at DESC,id DESC LIMIT 1;
 IF v_cursor IS DISTINCT FROM p_last_message_id OR EXISTS(SELECT 1 FROM public.messages WHERE story_id=p_story_id AND mini_story_turn AND processed_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'code','history_changed'); END IF;
 IF EXISTS(SELECT character_id FROM public.story_characters WHERE story_id=p_story_id EXCEPT SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL)
 OR EXISTS(SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL EXCEPT SELECT character_id FROM public.story_characters WHERE story_id=p_story_id) THEN RETURN jsonb_build_object('ok',false,'code','roster_mismatch'); END IF;
 SELECT count(*),coalesce(max(sort_order),-1)+1 INTO v_count,v_order FROM public.story_characters WHERE story_id=p_story_id;
 IF v_count NOT BETWEEN 1 AND 10 THEN RETURN jsonb_build_object('ok',false,'code','invalid_roster'); END IF;
 SELECT name INTO v_name FROM public.characters WHERE id=p_character_id AND lower(btrim(name)) NOT IN ('макс','max') AND CASE WHEN coalesce(btrim(age),'') ~ '^[0-9]{1,3}$' THEN btrim(age)::integer BETWEEN 18 AND 120 ELSE false END;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_character'); END IF;
 SELECT interval_id INTO v_interval FROM public.story_participation_intervals WHERE story_id=p_story_id AND character_id=p_character_id AND left_message_id IS NULL FOR UPDATE;
 IF p_action='leave' THEN
  IF v_interval IS NULL THEN RETURN jsonb_build_object('ok',false,'code','not_active'); END IF;
  IF v_count<=1 THEN RETURN jsonb_build_object('ok',false,'code','last_participant'); END IF;
  INSERT INTO public.messages(story_id,character_id,role,content,processed_at) VALUES(p_story_id,NULL,'user','[Подтверждённое автором событие] '||v_name||' завершает участие в текущей сцене. Остальные продолжают разговор.',clock_timestamp()) RETURNING id INTO v_event;
  UPDATE public.story_participation_intervals SET left_message_id=v_event WHERE interval_id=v_interval AND left_message_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Interval close not confirmed'; END IF;
  DELETE FROM public.story_characters WHERE story_id=p_story_id AND character_id=p_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Roster departure not confirmed'; END IF;
 ELSE
  IF v_interval IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'code','already_active'); END IF;
  IF v_count>=10 THEN RETURN jsonb_build_object('ok',false,'code','roster_full'); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=p_story_id AND character_id=p_character_id AND left_message_id IS NOT NULL) THEN RETURN jsonb_build_object('ok',false,'code','not_previous_participant'); END IF;
  INSERT INTO public.messages(story_id,character_id,role,content,processed_at) VALUES(p_story_id,NULL,'user','[Подтверждённое автором событие] '||v_name||' возвращается в текущую сцену. События отсутствия не становятся его воспоминаниями автоматически.',clock_timestamp()) RETURNING id INTO v_event;
  INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES(p_story_id,p_character_id,v_order);
  INSERT INTO public.story_participation_intervals(story_id,character_id,joined_message_id,source) VALUES(p_story_id,p_character_id,v_event,'returned');
 END IF;
 RETURN jsonb_build_object('ok',true,'eventId',v_event::text,'storyId',p_story_id,'characterId',p_character_id,'action',p_action);
END $$;
REVOKE ALL ON FUNCTION public.transition_story_participation(text,uuid,uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transition_story_participation(text,uuid,uuid,uuid,text,bigint) TO service_role;
COMMIT;
 THEN btrim(age)::integer BETWEEN 18 AND 120 ELSE false END)) THEN
  RETURN jsonb_build_object('ok',false,'code','invalid_character');
 END IF;
 v_result:=public.bootstrap_story_participation(p_chat_id,p_world_id,p_story_id);
 IF v_result->>'code'='already_initialized' AND (SELECT count(*) FROM public.story_participation_intervals WHERE story_id=p_story_id AND source='initial' AND left_message_id IS NULL)=v_count
 AND (SELECT count(*) FROM public.story_participation_intervals WHERE story_id=p_story_id)=v_count THEN
  RETURN jsonb_build_object('ok',true,'participants',v_count,'replayed',true);
 END IF;
 RETURN v_result;
END $;
REVOKE ALL ON FUNCTION public.bootstrap_new_story_participation(text,uuid,uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_new_story_participation(text,uuid,uuid,uuid[]) TO service_role;

-- Service caller must hold chat/city/world locks and independently validate
-- ordinary scene eligibility, confirmed location, no call or pending turn.
-- This isolated prototype is NOT a complete production endpoint.
CREATE FUNCTION public.transition_story_participation(
 p_chat_id text,p_world_id uuid,p_story_id uuid,p_character_id uuid,p_action text,p_last_message_id bigint
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE v_active text; v_cursor bigint; v_count integer; v_event bigint; v_interval bigint; v_name text; v_order integer;
BEGIN
 IF p_story_id IS NULL OR p_character_id IS NULL OR p_action IS NULL OR p_action NOT IN ('leave','return') OR p_last_message_id IS NULL THEN RETURN jsonb_build_object('ok',false,'code','invalid_request'); END IF;
 SELECT active_story_id INTO v_active FROM public.bot_chat_state WHERE chat_id=p_chat_id FOR UPDATE;
 IF v_active IS DISTINCT FROM p_story_id::text THEN RETURN jsonb_build_object('ok',false,'code','inactive_story'); END IF;
 PERFORM 1 FROM public.stories WHERE id=p_story_id AND world_id=p_world_id AND chat_id=p_chat_id AND adult_mode=false FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_story'); END IF;
 SELECT id INTO v_cursor FROM public.messages WHERE story_id=p_story_id ORDER BY created_at DESC,id DESC LIMIT 1;
 IF v_cursor IS DISTINCT FROM p_last_message_id OR EXISTS(SELECT 1 FROM public.messages WHERE story_id=p_story_id AND mini_story_turn AND processed_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'code','history_changed'); END IF;
 IF EXISTS(SELECT character_id FROM public.story_characters WHERE story_id=p_story_id EXCEPT SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL)
 OR EXISTS(SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL EXCEPT SELECT character_id FROM public.story_characters WHERE story_id=p_story_id) THEN RETURN jsonb_build_object('ok',false,'code','roster_mismatch'); END IF;
 SELECT count(*),coalesce(max(sort_order),-1)+1 INTO v_count,v_order FROM public.story_characters WHERE story_id=p_story_id;
 IF v_count NOT BETWEEN 1 AND 10 THEN RETURN jsonb_build_object('ok',false,'code','invalid_roster'); END IF;
 SELECT name INTO v_name FROM public.characters WHERE id=p_character_id AND lower(btrim(name)) NOT IN ('макс','max') AND CASE WHEN coalesce(btrim(age),'') ~ '^[0-9]{1,3}$' THEN btrim(age)::integer BETWEEN 18 AND 120 ELSE false END;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_character'); END IF;
 SELECT interval_id INTO v_interval FROM public.story_participation_intervals WHERE story_id=p_story_id AND character_id=p_character_id AND left_message_id IS NULL FOR UPDATE;
 IF p_action='leave' THEN
  IF v_interval IS NULL THEN RETURN jsonb_build_object('ok',false,'code','not_active'); END IF;
  IF v_count<=1 THEN RETURN jsonb_build_object('ok',false,'code','last_participant'); END IF;
  INSERT INTO public.messages(story_id,character_id,role,content,processed_at) VALUES(p_story_id,NULL,'user','[Подтверждённое автором событие] '||v_name||' завершает участие в текущей сцене. Остальные продолжают разговор.',clock_timestamp()) RETURNING id INTO v_event;
  UPDATE public.story_participation_intervals SET left_message_id=v_event WHERE interval_id=v_interval AND left_message_id IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Interval close not confirmed'; END IF;
  DELETE FROM public.story_characters WHERE story_id=p_story_id AND character_id=p_character_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Roster departure not confirmed'; END IF;
 ELSE
  IF v_interval IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'code','already_active'); END IF;
  IF v_count>=10 THEN RETURN jsonb_build_object('ok',false,'code','roster_full'); END IF;
  IF NOT EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=p_story_id AND character_id=p_character_id AND left_message_id IS NOT NULL) THEN RETURN jsonb_build_object('ok',false,'code','not_previous_participant'); END IF;
  INSERT INTO public.messages(story_id,character_id,role,content,processed_at) VALUES(p_story_id,NULL,'user','[Подтверждённое автором событие] '||v_name||' возвращается в текущую сцену. События отсутствия не становятся его воспоминаниями автоматически.',clock_timestamp()) RETURNING id INTO v_event;
  INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES(p_story_id,p_character_id,v_order);
  INSERT INTO public.story_participation_intervals(story_id,character_id,joined_message_id,source) VALUES(p_story_id,p_character_id,v_event,'returned');
 END IF;
 RETURN jsonb_build_object('ok',true,'eventId',v_event::text,'storyId',p_story_id,'characterId',p_character_id,'action',p_action);
END $$;
REVOKE ALL ON FUNCTION public.transition_story_participation(text,uuid,uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transition_story_participation(text,uuid,uuid,uuid,text,bigint) TO service_role;
COMMIT;
