BEGIN;

CREATE FUNCTION public.save_telegram_group_scene(p_turn_id bigint, p_story_id uuid, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $scene$
DECLARE
  v_turn public.messages%ROWTYPE;
  v_item jsonb;
  v_character uuid;
  v_ids uuid[] := '{}';
  v_existing integer;
BEGIN
  SELECT * INTO v_turn FROM public.messages
    WHERE id=p_turn_id AND story_id=p_story_id AND role='user'
      AND NOT mini_story_turn AND telegram_chat_id IS NOT NULL AND telegram_message_id IS NOT NULL
    FOR UPDATE;
  IF NOT FOUND OR v_turn.processed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid pending Telegram group turn';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid group scene';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_character := (v_item->>'character_id')::uuid;
    IF v_character IS NULL OR v_character=ANY(v_ids)
      OR coalesce(btrim(v_item->>'content'),'')='' OR length(v_item->>'content')>16000
      OR NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=p_story_id AND character_id=v_character)
    THEN
      RAISE EXCEPTION 'Invalid contribution';
    END IF;
    v_ids := array_append(v_ids,v_character);
  END LOOP;

  SELECT count(*) INTO v_existing FROM public.messages
    WHERE story_id=p_story_id AND role='assistant'
      AND reply_to_telegram_chat_id=v_turn.telegram_chat_id
      AND reply_to_telegram_message_id=v_turn.telegram_message_id;
  IF v_existing > 0 THEN
    IF v_existing <> cardinality(v_ids) OR EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.story_id=p_story_id AND m.role='assistant'
        AND m.reply_to_telegram_chat_id=v_turn.telegram_chat_id
        AND m.reply_to_telegram_message_id=v_turn.telegram_message_id
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(p_items) i
          WHERE (i->>'character_id')::uuid=m.character_id AND i->>'content'=m.content
        )
    ) THEN
      RAISE EXCEPTION 'Conflicting Telegram group replay';
    END IF;
    RETURN jsonb_build_object('ok',true,'replayed',true);
  END IF;

  UPDATE public.messages SET turn_responder_ids=to_jsonb(v_ids), turn_generation_mode='group' WHERE id=p_turn_id;
  INSERT INTO public.messages(story_id,character_id,role,content,reply_to_telegram_chat_id,reply_to_telegram_message_id)
    SELECT p_story_id,(item->>'character_id')::uuid,'assistant',item->>'content',
      v_turn.telegram_chat_id,v_turn.telegram_message_id
    FROM jsonb_array_elements(p_items) item;
  RETURN jsonb_build_object('ok',true,'replayed',false);
END;
$scene$;
REVOKE ALL ON FUNCTION public.save_telegram_group_scene(bigint,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_telegram_group_scene(bigint,uuid,jsonb) TO service_role;

COMMIT;
