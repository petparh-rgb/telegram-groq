-- Additive migration. Apply only after testing on an isolated PostgreSQL instance.
-- The bot's service role is the only API caller. Existing stories are untouched.
BEGIN;
CREATE TABLE public.story_invitations (
  token text PRIMARY KEY CHECK (token ~ '^[0-9a-f]{16}$'),
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  inviter_id uuid REFERENCES public.characters(id) ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('manual','character')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '30 minutes'),
  resolved_at timestamptz,
  event_message_id bigint UNIQUE,
  CHECK ((status = 'pending') = (resolved_at IS NULL)),
  CHECK ((status = 'accepted') = (event_message_id IS NOT NULL))
);
CREATE UNIQUE INDEX story_invitation_pending_unique ON public.story_invitations(story_id,character_id) WHERE status='pending';
CREATE UNIQUE INDEX story_invitation_accepted_unique ON public.story_invitations(story_id,character_id) WHERE status='accepted';
ALTER TABLE public.story_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.story_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.story_invitations TO service_role;

CREATE FUNCTION public.resolve_story_invitation(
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

  -- Wall-clock expiry is intentional: invitations must survive restarts but not
  -- remain actionable indefinitely even if the virtual city clock is paused.
  UPDATE public.story_invitations SET status='expired',resolved_at=now()
    WHERE story_id=p_story_id AND status='pending' AND expires_at<=now();
  IF p_action IN ('accept_invite','decline_invite') THEN
    SELECT * INTO v_inv FROM public.story_invitations WHERE token=p_token AND story_id=p_story_id FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'code','unknown_invitation'); END IF;
    IF v_inv.status='accepted' AND p_action='accept_invite' THEN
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
  RETURN jsonb_build_object('ok',true,'status','accepted','token',v_inv.token,'eventId',v_message_id::text);
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_story_invitation(text,uuid,uuid,text,uuid,text,uuid) TO service_role;
-- Batch arrivals: invoke the same transactional operation per member, within
-- one enclosing subtransaction. Any rejected member rolls back the entire batch.
CREATE FUNCTION public.add_story_invitation_group(
  p_chat_id text,p_world_id uuid,p_story_id uuid,p_character_ids uuid[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  v_id uuid;
  v_result jsonb;
  v_results jsonb:='[]'::jsonb;
  v_rejection text;
BEGIN
  IF p_character_ids IS NULL OR cardinality(p_character_ids)<1 OR cardinality(p_character_ids)>10
     OR array_position(p_character_ids,NULL) IS NOT NULL THEN
    RETURN jsonb_build_object('ok',false,'code','invalid_character');
  END IF;
  BEGIN
    FOREACH v_id IN ARRAY p_character_ids LOOP
      v_result:=public.resolve_story_invitation(p_chat_id,p_world_id,p_story_id,'invite',v_id,NULL,NULL);
      IF NOT coalesce((v_result->>'ok')::boolean,false) AND v_result->>'code' IS DISTINCT FROM 'already_member' THEN
        v_rejection:=coalesce(v_result->>'code','invalid_character');
        RAISE EXCEPTION USING ERRCODE='P3440',MESSAGE=v_rejection;
      END IF;
      v_results:=v_results||jsonb_build_array(v_result);
    END LOOP;
  EXCEPTION WHEN SQLSTATE 'P3440' THEN
    RETURN jsonb_build_object('ok',false,'code',v_rejection);
  END;
  RETURN jsonb_build_object('ok',true,'results',v_results);
END;
$$;
REVOKE ALL ON FUNCTION public.add_story_invitation_group(text,uuid,uuid,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_story_invitation_group(text,uuid,uuid,uuid[]) TO service_role;
COMMIT;
