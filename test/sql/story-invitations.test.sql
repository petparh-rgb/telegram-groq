-- Run after fixture and migration, only in disposable CI database.
INSERT INTO public.characters VALUES
('00000000-0000-0000-0000-000000000001','София','30'),
('00000000-0000-0000-0000-000000000002','Анна','29'),
('00000000-0000-0000-0000-000000000003','Артём','32'),
('00000000-0000-0000-0000-000000000004','Макс','35'),
('00000000-0000-0000-0000-000000000005','Тест','17'),
('00000000-0000-0000-0000-000000000006','Виктория','30');
INSERT INTO public.stories VALUES
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','test-chat'),
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','other-chat');
INSERT INTO public.bot_chat_state VALUES ('test-chat','10000000-0000-0000-0000-000000000001');
INSERT INTO public.story_characters VALUES ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',0);

-- Inject a failure after membership insert and before the event is saved.
CREATE FUNCTION public.test_fail_message() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('test.fail_message',true)='yes' THEN RAISE EXCEPTION 'injected message failure'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER test_fail_message BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.test_fail_message();
-- Also inject a failure after event insert and before the status change.
CREATE FUNCTION public.test_fail_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='accepted' AND current_setting('test.fail_status',true)='yes' THEN RAISE EXCEPTION 'injected status failure'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER test_fail_status BEFORE UPDATE ON public.story_invitations FOR EACH ROW EXECUTE FUNCTION public.test_fail_status();

SET ROLE service_role;
DO $$
DECLARE
 s uuid:='10000000-0000-0000-0000-000000000001';
 w uuid:='20000000-0000-0000-0000-000000000001';
 a uuid:='00000000-0000-0000-0000-000000000001';
 b uuid:='00000000-0000-0000-0000-000000000002';
 c uuid:='00000000-0000-0000-0000-000000000003';
 v uuid:='00000000-0000-0000-0000-000000000006';
 r jsonb; tok text; event_id text; fail text;
BEGIN
 r:=public.resolve_story_invitation('test-chat',w,s,'propose',b,NULL,a);
 IF r->>'status' IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'proposal failed %',r; END IF;
 tok:=r->>'token';
 IF public.resolve_story_invitation('test-chat',w,s,'propose',b,NULL,a)->>'token' IS DISTINCT FROM tok THEN RAISE EXCEPTION 'proposal duplicated'; END IF;
 FOREACH fail IN ARRAY ARRAY['message','status'] LOOP
   PERFORM set_config('test.fail_'||fail,'yes',true);
   BEGIN
     PERFORM public.resolve_story_invitation('test-chat',w,s,'accept_invite',NULL,tok,NULL);
     RAISE EXCEPTION 'expected failure was not raised';
   EXCEPTION WHEN raise_exception THEN
     IF SQLERRM <> 'injected '||fail||' failure' THEN RAISE; END IF;
   END;
   PERFORM set_config('test.fail_'||fail,'no',true);
   IF EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=s AND character_id=b)
      OR EXISTS(SELECT 1 FROM public.messages WHERE story_id=s)
      OR (SELECT status FROM public.story_invitations WHERE token=tok) IS DISTINCT FROM 'pending'
      THEN RAISE EXCEPTION 'partial state after % failure',fail; END IF;
 END LOOP;
 r:=public.resolve_story_invitation('test-chat',w,s,'accept_invite',NULL,tok,NULL);
 event_id:=r->>'eventId';
 IF r->>'status' IS DISTINCT FROM 'accepted' OR event_id IS NULL THEN RAISE EXCEPTION 'accept failed %',r; END IF;
 r:=public.resolve_story_invitation('test-chat',w,s,'accept_invite',NULL,tok,NULL);
 IF r->>'eventId' IS DISTINCT FROM event_id OR r->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'retry not idempotent'; END IF;
 IF (SELECT count(*) FROM public.messages WHERE story_id=s)<>1 OR (SELECT count(*) FROM public.story_characters WHERE story_id=s)<>2 THEN RAISE EXCEPTION 'duplicate member or event'; END IF;
 IF (SELECT event_message_id::text FROM public.story_invitations WHERE token=tok) IS DISTINCT FROM event_id THEN RAISE EXCEPTION 'event link missing'; END IF;
 IF public.resolve_story_invitation('other-chat',w,s,'accept_invite',NULL,tok,NULL)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'cross-chat access'; END IF;
 IF public.resolve_story_invitation('test-chat','20000000-0000-0000-0000-000000000002',s,'invite',c)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'cross-world access'; END IF;
 IF public.resolve_story_invitation('test-chat',w,s,'decline_invite',NULL,tok)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'accepted invitation declined'; END IF;
 r:=public.resolve_story_invitation('test-chat',w,s,'propose',c,NULL,a);tok:=r->>'token';
 IF public.resolve_story_invitation('test-chat',w,s,'decline_invite',NULL,tok)->>'status' IS DISTINCT FROM 'declined' THEN RAISE EXCEPTION 'decline failed'; END IF;
 IF public.resolve_story_invitation('test-chat',w,s,'decline_invite',NULL,tok)->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'decline retry failed'; END IF;
 IF public.resolve_story_invitation('test-chat',w,s,'accept_invite',NULL,tok)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'declined invitation accepted'; END IF;
 IF EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=s AND character_id=c) THEN RAISE EXCEPTION 'decline added member'; END IF;
 IF public.resolve_story_invitation('test-chat',w,s,'invite','00000000-0000-0000-0000-000000000004')->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'player added'; END IF;
 IF public.resolve_story_invitation('test-chat',w,s,'invite','00000000-0000-0000-0000-000000000005')->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'invalid age accepted'; END IF;
 PERFORM set_config('test.fail_message','yes',true);
 BEGIN
   PERFORM public.resolve_story_invitation('test-chat',w,s,'invite',v);
   RAISE EXCEPTION 'expected direct failure';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'injected message failure' THEN RAISE; END IF; END;
 PERFORM set_config('test.fail_message','no',true);
 IF EXISTS(SELECT 1 FROM public.story_invitations WHERE story_id=s AND character_id=v) OR EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=s AND character_id=v) THEN RAISE EXCEPTION 'direct invite partial write'; END IF;
 r:=public.resolve_story_invitation('test-chat',w,s,'invite',v);event_id:=r->>'eventId';
 IF event_id IS NULL OR public.resolve_story_invitation('test-chat',w,s,'invite',v)->>'eventId' IS DISTINCT FROM event_id THEN RAISE EXCEPTION 'direct retry failed'; END IF;
 IF (SELECT count(*) FROM public.messages WHERE story_id=s)<>2 THEN RAISE EXCEPTION 'duplicate direct event'; END IF;
END $$;
-- Expiration and batch rollback tests.
DO $$
DECLARE
 s uuid:='10000000-0000-0000-0000-000000000001';
 w uuid:='20000000-0000-0000-0000-000000000001';
 a uuid:='00000000-0000-0000-0000-000000000001';
 c uuid:='00000000-0000-0000-0000-000000000003';
 max_id uuid:='00000000-0000-0000-0000-000000000004';
 r jsonb; tok text; new_tok text;
BEGIN
 r:=public.resolve_story_invitation('test-chat',w,s,'propose',c,NULL,a);tok:=r->>'token';
 UPDATE public.story_invitations SET expires_at=now()-interval '1 second' WHERE token=tok;
 r:=public.resolve_story_invitation('test-chat',w,s,'accept_invite',NULL,tok);
 IF r->>'code' IS DISTINCT FROM 'expired' OR (SELECT status FROM public.story_invitations WHERE token=tok) IS DISTINCT FROM 'expired' THEN RAISE EXCEPTION 'expiration failed'; END IF;
 r:=public.resolve_story_invitation('test-chat',w,s,'propose',c,NULL,a);new_tok:=r->>'token';
 IF new_tok IS NULL OR new_tok=tok THEN RAISE EXCEPTION 'expired proposal reused'; END IF;
 r:=public.add_story_invitation_group('test-chat',w,s,ARRAY[c,max_id]);
 IF r->>'ok' IS DISTINCT FROM 'false' OR r->>'code' IS DISTINCT FROM 'invalid_character' THEN RAISE EXCEPTION 'batch rejection failed %',r; END IF;
 IF EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=s AND character_id=c)
    OR (SELECT status FROM public.story_invitations WHERE token=new_tok) IS DISTINCT FROM 'pending'
    OR (SELECT count(*) FROM public.messages WHERE story_id=s)<>2 THEN RAISE EXCEPTION 'partial group persisted'; END IF;
 r:=public.add_story_invitation_group('test-chat',w,s,ARRAY[c,a]);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.messages WHERE story_id=s)<>3 THEN RAISE EXCEPTION 'batch failed %',r; END IF;
 r:=public.add_story_invitation_group('test-chat',w,s,ARRAY[c,a]);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.messages WHERE story_id=s)<>3 THEN RAISE EXCEPTION 'batch replay duplicated event'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid)','EXECUTE') THEN RAISE EXCEPTION 'RPC exposed to client roles'; END IF;
 IF has_function_privilege('anon','public.add_story_invitation_group(text,uuid,uuid,uuid[])','EXECUTE') OR has_function_privilege('authenticated','public.add_story_invitation_group(text,uuid,uuid,uuid[])','EXECUTE') THEN RAISE EXCEPTION 'Group RPC exposed to client roles'; END IF;
END $$;
