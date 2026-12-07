-- Synthetic disposable fixture only.
INSERT INTO public.characters VALUES
('00000000-0000-0000-0000-000000000001','Test A','30'),
('00000000-0000-0000-0000-000000000002','Test B','31'),
('00000000-0000-0000-0000-000000000003','Test C','32');
INSERT INTO public.stories(id,world_id,chat_id,adult_mode) VALUES
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','test',false);
INSERT INTO public.bot_chat_state VALUES('test','10000000-0000-0000-0000-000000000001');
INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',0);
INSERT INTO public.messages(story_id,character_id,role,content) VALUES
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','assistant','Original message remains');
CREATE FUNCTION public.test_fail_roster_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF current_setting('test.fail_delete',true)='yes' THEN RAISE EXCEPTION 'injected departure failure'; END IF; RETURN OLD;
END $$;
CREATE TRIGGER test_fail_roster_delete BEFORE DELETE ON public.story_characters FOR EACH ROW EXECUTE FUNCTION public.test_fail_roster_delete();
SET ROLE service_role;
DO $$
DECLARE
 s uuid:='10000000-0000-0000-0000-000000000001'; w uuid:='20000000-0000-0000-0000-000000000001';
 a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002';
 c uuid:='00000000-0000-0000-0000-000000000003';
 r jsonb; j bigint; l bigint; absence bigint; ret bigint; old_token text; new_event bigint;
BEGIN
 r:=public.resolve_story_invitation('test',w,s,'invite',b); j:=(r->>'eventId')::bigint;
 IF j IS NULL THEN RAISE EXCEPTION 'Fixture invitation failed'; END IF;
 r:=public.inspect_story_participation('test',w,s);
 IF r->>'consistentSurvivingRecords' IS DISTINCT FROM 'true' OR r->>'requiresHistoricalReview' IS DISTINCT FROM 'true' OR EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=s) THEN RAISE EXCEPTION 'Preflight changed history %',r; END IF;
 r:=public.bootstrap_story_participation('test',w,s);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.story_participation_intervals)<>2 THEN RAISE EXCEPTION 'Bootstrap failed %',r; END IF;
 IF (SELECT joined_message_id FROM public.story_participation_intervals WHERE character_id=b) IS DISTINCT FROM j THEN RAISE EXCEPTION 'Invitation boundary lost'; END IF;
 IF (SELECT joined_message_id FROM public.story_participation_intervals WHERE character_id=a) IS NOT NULL THEN RAISE EXCEPTION 'Invented initial timestamp'; END IF;
 IF public.bootstrap_story_participation('test',w,s)->>'code' IS DISTINCT FROM 'already_initialized' THEN RAISE EXCEPTION 'Duplicate bootstrap'; END IF;
 IF public.transition_story_participation('wrong',w,s,b,'leave',j)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Cross-chat mutation'; END IF;
 IF public.transition_story_participation('test',w,s,b,'leave',j-1)->>'code' IS DISTINCT FROM 'history_changed' THEN RAISE EXCEPTION 'Stale cursor accepted'; END IF;
 PERFORM set_config('test.fail_delete','yes',true);
 BEGIN
  PERFORM public.transition_story_participation('test',w,s,b,'leave',j);
  RAISE EXCEPTION 'Expected injected failure';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'injected departure failure' THEN RAISE; END IF; END;
 PERFORM set_config('test.fail_delete','no',true);
 IF (SELECT count(*) FROM public.messages)<>2 OR (SELECT count(*) FROM public.story_characters)<>2 OR EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE left_message_id IS NOT NULL) THEN RAISE EXCEPTION 'Partial departure'; END IF;
 r:=public.transition_story_participation('test',w,s,b,'leave',j); l:=(r->>'eventId')::bigint;
 IF l IS NULL OR (SELECT count(*) FROM public.story_characters)<>1 OR (SELECT left_message_id FROM public.story_participation_intervals WHERE character_id=b) IS DISTINCT FROM l THEN RAISE EXCEPTION 'Departure failed %',r; END IF;
 IF public.transition_story_participation('test',w,s,a,'leave',l)->>'code' IS DISTINCT FROM 'last_participant' THEN RAISE EXCEPTION 'Last participant removed'; END IF;
 SELECT token INTO old_token FROM public.story_invitations WHERE character_id=b AND status='accepted';
 IF public.resolve_story_invitation('test',w,s,'accept_invite',NULL,old_token)->>'code' IS DISTINCT FROM 'return_required' OR public.resolve_story_invitation('test',w,s,'invite',b)->>'code' IS DISTINCT FROM 'return_required' THEN RAISE EXCEPTION 'Old invite bypassed return interval'; END IF;
 IF public.transition_story_participation('test',w,s,b,'leave',j)->>'code' IS DISTINCT FROM 'history_changed' THEN RAISE EXCEPTION 'Replay changed state'; END IF;
 INSERT INTO public.messages(story_id,character_id,role,content) VALUES(s,a,'assistant','Event during absence') RETURNING id INTO absence;
 r:=public.transition_story_participation('test',w,s,b,'return',absence);ret:=(r->>'eventId')::bigint;
 IF ret IS NULL OR (SELECT count(*) FROM public.story_characters)<>2 OR (SELECT count(*) FROM public.story_participation_intervals WHERE character_id=b)<>2 THEN RAISE EXCEPTION 'Return failed %',r; END IF;
 IF (SELECT joined_message_id FROM public.story_participation_intervals WHERE character_id=b AND left_message_id IS NULL) IS DISTINCT FROM ret THEN RAISE EXCEPTION 'Return interval missing'; END IF;
 IF (SELECT count(*) FROM public.messages)<>5 OR NOT EXISTS(SELECT 1 FROM public.messages WHERE content='Original message remains') OR NOT EXISTS(SELECT 1 FROM public.story_invitations WHERE character_id=b AND event_message_id=j AND status='accepted') THEN RAISE EXCEPTION 'Historical data changed'; END IF;
 IF public.transition_story_participation('test',w,s,b,'return',ret)->>'code' IS DISTINCT FROM 'already_active' THEN RAISE EXCEPTION 'Duplicate return'; END IF;
 r:=public.resolve_story_invitation('test',w,s,'invite',c);new_event:=(r->>'eventId')::bigint;
 IF new_event IS NULL OR (SELECT joined_message_id FROM public.story_participation_intervals WHERE character_id=c) IS DISTINCT FROM new_event THEN RAISE EXCEPTION 'New invitation interval not recorded'; END IF;
 SET CONSTRAINTS ALL IMMEDIATE;
 BEGIN
  DELETE FROM public.story_characters WHERE story_id=s AND character_id=c;
  RAISE EXCEPTION 'Expected roster guard';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Managed participation roster mismatch' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM public.story_characters)<>3 OR (SELECT count(*) FROM public.story_participation_intervals WHERE left_message_id IS NULL)<>3 THEN RAISE EXCEPTION 'Roster guard left partial state'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('anon','public.story_participation_intervals','SELECT') OR has_table_privilege('authenticated','public.story_participation_intervals','SELECT') OR has_function_privilege('anon','public.transition_story_participation(text,uuid,uuid,uuid,text,bigint)','EXECUTE') OR has_function_privilege('authenticated','public.transition_story_participation(text,uuid,uuid,uuid,text,bigint)','EXECUTE') THEN RAISE EXCEPTION 'Participation API exposed'; END IF;
END $$;
SELECT 'Story participation assertions passed' AS result;

-- New empty story initialization is separate from historical reconciliation.
INSERT INTO public.stories(id,world_id,chat_id,adult_mode) VALUES
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','new-test',false);
INSERT INTO public.bot_chat_state VALUES('new-test','10000000-0000-0000-0000-000000000002');
INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES
('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',0);
SET ROLE service_role;
DO $$
DECLARE s uuid:='10000000-0000-0000-0000-000000000002'; w uuid:='20000000-0000-0000-0000-000000000001';
 a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002'; r jsonb;
BEGIN
 IF public.bootstrap_new_story_participation('new-test',w,s,ARRAY[a,a])->>'code' IS DISTINCT FROM 'invalid_roster' THEN RAISE EXCEPTION 'Duplicate roster accepted'; END IF;
 IF public.bootstrap_new_story_participation('new-test',w,s,ARRAY[b])->>'code' IS DISTINCT FROM 'roster_mismatch' THEN RAISE EXCEPTION 'Wrong roster accepted'; END IF;
 IF public.bootstrap_new_story_participation('wrong',w,s,ARRAY[a])->>'code' IS DISTINCT FROM 'inactive_story' THEN RAISE EXCEPTION 'Wrong account accepted'; END IF;
 r:=public.bootstrap_new_story_participation('new-test',w,s,ARRAY[a]);
 IF r->>'ok' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.story_participation_intervals WHERE story_id=s)<>1 THEN RAISE EXCEPTION 'New story bootstrap failed %',r; END IF;
 IF public.bootstrap_new_story_participation('new-test',w,s,ARRAY[a])->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'New bootstrap replay failed'; END IF;
 INSERT INTO public.messages(story_id,character_id,role,content) VALUES(s,a,'assistant','Existing dialogue');
 IF public.bootstrap_new_story_participation('new-test',w,s,ARRAY[a])->>'code' IS DISTINCT FROM 'not_new_story' THEN RAISE EXCEPTION 'Non-empty story accepted'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.bootstrap_new_story_participation(text,uuid,uuid,uuid[])','EXECUTE') OR has_function_privilege('authenticated','public.bootstrap_new_story_participation(text,uuid,uuid,uuid[])','EXECUTE') THEN RAISE EXCEPTION 'Bootstrap exposed'; END IF;
END $$;

DO $guardtest$
BEGIN
 IF EXISTS(SELECT 1 FROM public.stories WHERE participation_managed=false AND id IN(SELECT story_id FROM public.story_participation_intervals)) THEN RAISE EXCEPTION 'Missing durable marker'; END IF;
 BEGIN
  UPDATE public.stories SET participation_managed=false WHERE participation_managed=true;
  RAISE EXCEPTION 'Expected downgrade rejection';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Managed participation cannot be disabled' THEN RAISE; END IF; END;
END $guardtest$;

DO $inspecttest$
DECLARE s uuid:='10000000-0000-0000-0000-000000000003'; w uuid:='20000000-0000-0000-0000-000000000001'; a uuid:='00000000-0000-0000-0000-000000000001'; b uuid:='00000000-0000-0000-0000-000000000002'; r jsonb;
BEGIN
 INSERT INTO public.stories(id,world_id,chat_id,adult_mode) VALUES(s,w,'legacy-test',false);
 INSERT INTO public.bot_chat_state VALUES('legacy-test',s::text);
 INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES(s,a,0);
 INSERT INTO public.messages(story_id,character_id,role,content) VALUES(s,b,'assistant','Unresolved historic participant');
 r:=public.inspect_story_participation('legacy-test',w,s);
 IF r->>'unresolvedMessages' IS DISTINCT FROM '1' OR r->>'consistentSurvivingRecords' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Unresolved history accepted %',r; END IF;
 IF public.bootstrap_story_participation('legacy-test',w,s)->>'ok' IS DISTINCT FROM 'false' OR EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=s) THEN RAISE EXCEPTION 'Unsafe legacy bootstrap'; END IF;
 IF public.inspect_story_participation('wrong',w,s)->>'ok' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Foreign story inspection'; END IF;
 IF has_function_privilege('anon','public.inspect_story_participation(text,uuid,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.inspect_story_participation(text,uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Inspection exposed'; END IF;
END $inspecttest$;
