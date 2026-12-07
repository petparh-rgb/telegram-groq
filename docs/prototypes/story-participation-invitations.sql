-- PROTOTYPE ONLY. Requires story-participation.sql and integration review.
BEGIN;
CREATE OR REPLACE FUNCTION public.resolve_story_invitation(
  p_chat_id text, p_world_id uuid, p_story_id uuid, p_action text,
  p_character_id uuid DEFAULT NULL, p_token text DEFAULT NULL, p_inviter_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  v_inv public.story_invitations%ROWTYPE;
  v_character public.characters%ROWTYPE;
  v_active text;
  v_message_id bigint;
  v_order integer;
  v_count integer;
  v_token text;
  v_managed boolean;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('invite','propose','accept_invite','decline_invite') THEN
    RETURN jsonb_build_object('ok',false,'code','invalid_action');
  END IF;
  -- Serialize against active-story switches, and against other membership writers
  -- that use this function. Do not rely on a process-local cache or lease alone.
  SELECT active_story_id INTO v_active FROM public.bot_chat_state WHERE chat_id=p_chat_id FOR UPDATE;
  IF v_active IS DISTINCT FROM p_story_id::text THEN
    RETURN jsonb_build_object('ok',false,'code','inactive_story');
  END IF;
  PERFORM 1 FROM public.stories WHERE id=p_story_id AND world_id=p_world_id AND chat_id=p_chat_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','invalid_story'); END IF;

  SELECT EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=p_story_id) INTO v_managed;
  IF v_managed AND (EXISTS(SELECT character_id FROM public.story_characters WHERE story_id=p_story_id EXCEPT SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL)
    OR EXISTS(SELECT character_id FROM public.story_participation_intervals WHERE story_id=p_story_id AND left_message_id IS NULL EXCEPT SELECT character_id FROM public.story_characters WHERE story_id=p_story_id)) THEN
    RETURN jsonb_build_object('ok',false,'code','roster_mismatch');
  END IF;
  -- Wall-clock expiry is intentional: invitations must survive restarts but not
  -- remain actionable indefinitely even if the virtual city clock is paused.
  UPDATE public.story_invitations SET status='expired',resolved_at=now()
    WHERE story_id=p_story_id AND status='pending' AND expires_at<=now();
  IF p_action IN ('accept_invite','decline_invite') THEN
    SELECT * INTO v_inv FROM public.story_invitations WHERE token=p_token AND story_id=p_story_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','unknown_invitation'); END IF;
    IF v_inv.status='accepted' AND p_action='accept_invite' THEN
      IF v_managed AND NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=p_story_id AND character_id=v_inv.character_id) THEN
        RETURN jsonb_build_object('ok',false,'code','return_required');
      END IF;
      RETURN jsonb_build_object('ok',true,'status','accepted','token',v_inv.token,'eventId',v_inv.event_message_id::text,'replayed',true);
    END IF;
    IF v_inv.status='declined' AND p_action='decline_invite' THEN
      RETURN jsonb_build_object('ok',true,'status','declined','token',v_inv.token,'replayed',true);
    END IF;
    IF v_inv.status='expired' THEN RETURN jsonb_build_object('ok',false,'code','expired'); END IF;
    IF v_inv.status<>'pending' THEN RETURN jsonb_build_object('ok',false,'code','already_resolved'); END IF;
    IF p_action='decline_invite' THEN
      UPDATE public.story_invitations SET status='declined',resolved_at=now() WHERE token=v_inv.token;
      RETURN jsonb_build_object('ok',true,'status','declined','token',v_inv.token);
    END IF;
    p_character_id:=v_inv.character_id;
  END IF;
  SELECT * INTO v_character FROM public.characters WHERE id=p_character_id;
  IF NOT FOUND OR lower(btrim(v_character.name))='макс' OR lower(btrim(v_character.name))='max'
     OR coalesce(btrim(v_character.age),'') !~ '^[0-9]{1,3}$' THEN
    RETURN jsonb_build_object('ok',false,'code','invalid_character');
  END IF;
  IF btrim(v_character.age)::integer NOT BETWEEN 18 AND 120 THEN
    RETURN jsonb_build_object('ok',false,'code','invalid_character');
  END IF;
  IF EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=p_story_id AND character_id=p_character_id) THEN
    IF p_action='invite' THEN
      SELECT * INTO v_inv FROM public.story_invitations WHERE story_id=p_story_id AND character_id=p_character_id AND status='accepted';
      IF FOUND THEN RETURN jsonb_build_object('ok',true,'status','accepted','token',v_inv.token,'eventId',v_inv.event_message_id::text,'replayed',true); END IF;
    END IF;
    RETURN jsonb_build_object('ok',false,'code','already_member');
  END IF;
  IF v_managed AND EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=p_story_id AND character_id=p_character_id) THEN
    RETURN jsonb_build_object('ok',false,'code','return_required');
  END IF;
  SELECT count(*),coalesce(max(sort_order),-1)+1 INTO v_count,v_order FROM public.story_characters WHERE story_id=p_story_id;
  IF v_count>=10 THEN RETURN jsonb_build_object('ok',false,'code','roster_full'); END IF;
  IF p_action='propose' THEN
    IF p_inviter_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=p_story_id AND character_id=p_inviter_id) THEN
      RETURN jsonb_build_object('ok',false,'code','invalid_inviter');
    END IF;
    SELECT * INTO v_inv FROM public.story_invitations WHERE story_id=p_story_id AND character_id=p_character_id AND status='pending';
    IF FOUND THEN RETURN jsonb_build_object('ok',true,'status','pending','token',v_inv.token,'replayed',true); END IF;
    v_token:=substr(replace(gen_random_uuid()::text,'-',''),1,16);
    INSERT INTO public.story_invitations(token,story_id,character_id,inviter_id,source)
      VALUES(v_token,p_story_id,p_character_id,p_inviter_id,'character');
    RETURN jsonb_build_object('ok',true,'status','pending','token',v_token);
  END IF;
  IF p_action='invite' THEN
    SELECT * INTO v_inv FROM public.story_invitations WHERE story_id=p_story_id AND character_id=p_character_id AND status='pending' FOR UPDATE;
    IF NOT FOUND THEN
      v_token:=substr(replace(gen_random_uuid()::text,'-',''),1,16);
      INSERT INTO public.story_invitations(token,story_id,character_id,source) VALUES(v_token,p_story_id,p_character_id,'manual') RETURNING * INTO v_inv;
    END IF;
  END IF;
  -- All three writes commit or roll back together. The existing message role
  -- is retained for compatibility with the current story context pipeline.
  INSERT INTO public.story_characters(story_id,character_id,sort_order) VALUES(p_story_id,p_character_id,v_order);
  INSERT INTO public.messages(story_id,character_id,role,content)
    VALUES(p_story_id,NULL,'user','СЮЖЕТНОЕ СОБЫТИЕ — НОВЫЙ УЧАСТНИК: '||v_character.name||' [ID: '||p_character_id::text||'] приглашён в историю. Органично введи персонажа в следующем ходе, учитывай его личность и не переписывай прошлые события.')
    RETURNING id INTO v_message_id;
  IF v_message_id IS NULL THEN RAISE EXCEPTION 'Invitation event not recorded'; END IF;
  UPDATE public.story_invitations SET status='accepted',resolved_at=now(),event_message_id=v_message_id WHERE token=v_inv.token AND status='pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation status not committed'; END IF;
  IF v_managed THEN
    INSERT INTO public.story_participation_intervals(story_id,character_id,joined_message_id,source)
      VALUES(p_story_id,p_character_id,v_message_id,'invited');
  END IF;
  RETURN jsonb_build_object('ok',true,'status','accepted','token',v_inv.token,'eventId',v_message_id::text);
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid) TO service_role;

-- Check consistency at transaction commit, after invitation or departure writes.
-- Existing unmanaged stories keep their original behavior. A story being deleted
-- is exempt; deletion policy is still enforced by the existing protection layer.
CREATE FUNCTION public.check_managed_story_roster() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE v_story uuid;
BEGIN
 v_story:=CASE WHEN TG_OP='DELETE' THEN OLD.story_id ELSE NEW.story_id END;
 IF TG_OP='UPDATE' AND NEW.story_id IS DISTINCT FROM OLD.story_id THEN
  RAISE EXCEPTION 'Moving a membership between stories is not supported';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stories WHERE id=v_story) OR
 NOT EXISTS(SELECT 1 FROM public.story_participation_intervals WHERE story_id=v_story) THEN RETURN NULL; END IF;
 IF EXISTS(SELECT character_id FROM public.story_characters WHERE story_id=v_story EXCEPT SELECT character_id FROM public.story_participation_intervals WHERE story_id=v_story AND left_message_id IS NULL)
 OR EXISTS(SELECT character_id FROM public.story_participation_intervals WHERE story_id=v_story AND left_message_id IS NULL EXCEPT SELECT character_id FROM public.story_characters WHERE story_id=v_story) THEN
  RAISE EXCEPTION 'Managed participation roster mismatch';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER managed_story_roster_check AFTER INSERT OR UPDATE OR DELETE ON public.story_characters
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_managed_story_roster();
CREATE CONSTRAINT TRIGGER managed_story_interval_check AFTER INSERT OR UPDATE OR DELETE ON public.story_participation_intervals
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_managed_story_roster();
REVOKE ALL ON FUNCTION public.check_managed_story_roster() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.check_managed_story_roster() TO service_role;

COMMIT;
