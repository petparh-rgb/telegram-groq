BEGIN;
CREATE FUNCTION public.reject_synthetic_group_reply() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.content='Сбой записи' THEN RAISE EXCEPTION 'Injected insert failure'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reject_synthetic_group_reply BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.reject_synthetic_group_reply();
SET LOCAL ROLE service_role;

DO $test$
DECLARE
  story uuid := 'b0000000-0000-0000-0000-000000000001';
  alice uuid := 'b0000000-0000-0000-0000-000000000002';
  bob uuid := 'b0000000-0000-0000-0000-000000000003';
  turn_id bigint;
  items jsonb;
  result jsonb;
BEGIN
  INSERT INTO public.story_characters VALUES (story,alice),(story,bob);
  INSERT INTO public.messages(story_id,role,content,telegram_chat_id,telegram_message_id)
    VALUES(story,'user','Начало','123',456) RETURNING id INTO turn_id;
  items := jsonb_build_array(
    jsonb_build_object('character_id',alice,'content','Первый ответ'),
    jsonb_build_object('character_id',bob,'content','Второй ответ')
  );

  BEGIN
    PERFORM public.save_telegram_group_scene(turn_id,story,
      jsonb_set(items,'{1,content}','""'::jsonb));
    RAISE EXCEPTION 'Invalid scene was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Invalid contribution' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.save_telegram_group_scene(turn_id,story,
      jsonb_set(items,'{1,content}','"Сбой записи"'::jsonb));
    RAISE EXCEPTION 'Injected failure was not raised';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Injected insert failure' THEN RAISE; END IF;
  END;
  IF EXISTS(SELECT 1 FROM public.messages WHERE reply_to_telegram_chat_id='123')
    OR EXISTS(SELECT 1 FROM public.messages WHERE id=turn_id AND turn_responder_ids IS NOT NULL)
  THEN RAISE EXCEPTION 'Partial scene escaped rollback'; END IF;

  result := public.save_telegram_group_scene(turn_id,story,items);
  IF result <> '{"ok":true,"replayed":false}'::jsonb THEN RAISE EXCEPTION 'Initial write failed'; END IF;
  result := public.save_telegram_group_scene(turn_id,story,items);
  IF result <> '{"ok":true,"replayed":true}'::jsonb THEN RAISE EXCEPTION 'Replay failed'; END IF;
  IF (SELECT count(*) FROM public.messages WHERE reply_to_telegram_chat_id='123' AND reply_to_telegram_message_id=456) <> 2
    OR (SELECT turn_responder_ids FROM public.messages WHERE id=turn_id) <> to_jsonb(ARRAY[alice,bob])
  THEN RAISE EXCEPTION 'Scene replies or contributor list incorrect'; END IF;

  BEGIN
    PERFORM public.save_telegram_group_scene(turn_id,story,jsonb_set(items,'{0,content}','"Другой ответ"'));
    RAISE EXCEPTION 'Conflicting replay was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Conflicting Telegram group replay' THEN RAISE; END IF;
  END;
END;
$test$;

ROLLBACK;
