BEGIN;
CREATE TABLE public.story_relationship_plans (
  turn_id bigint NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('pair','player')),
  changes jsonb NOT NULL CHECK (jsonb_typeof(changes)='array' AND jsonb_array_length(changes)<=100),
  applied_keys text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(turn_id,kind)
);
ALTER TABLE public.story_relationship_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.story_relationship_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE ON public.story_relationship_plans TO service_role;

-- Apply exactly one stored change. The relationship write and its permanent
-- replay marker share the same transaction, independent of bounded history.
CREATE FUNCTION public.apply_story_relationship_change(p_turn_id bigint,p_kind text,p_key text,p_player_id bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $rel$
DECLARE
  v_plan public.story_relationship_plans%ROWTYPE;
  v_change jsonb;
  v_story uuid;
  v_char uuid;
  v_target uuid;
  v_marker text;
  v_history text;
  v_manual boolean;
  v_trust integer;
  v_affection integer;
  v_tension integer;
  v_attraction integer;
BEGIN
  SELECT * INTO v_plan FROM public.story_relationship_plans WHERE turn_id=p_turn_id AND kind=p_kind FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing relationship plan'; END IF;
  IF p_key=ANY(v_plan.applied_keys) THEN RETURN jsonb_build_object('ok',true,'replayed',true); END IF;
  SELECT item INTO v_change FROM jsonb_array_elements(v_plan.changes) AS item
    WHERE CASE WHEN p_kind='pair' THEN (item->>'character_id')||':'||(item->>'target_character_id') ELSE item->>'character_id' END=p_key LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change not in stored plan'; END IF;
  SELECT story_id INTO v_story FROM public.messages WHERE id=p_turn_id AND role='user';
  IF v_story IS NULL THEN RAISE EXCEPTION 'Invalid story turn'; END IF;
  v_char:=(v_change->>'character_id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=v_story AND character_id=v_char) THEN RAISE EXCEPTION 'Invalid character'; END IF;
  v_marker:='[turn:'||p_turn_id::text||']';
  v_history:=v_marker||' '||left(coalesce(v_change->>'history','Story relationship update'),250);
  v_trust:=greatest(-5,least(5,coalesce((v_change->>'trust')::integer,0)));
  v_affection:=greatest(-5,least(5,coalesce((v_change->>'affection')::integer,0)));
  v_tension:=greatest(-5,least(5,coalesce((v_change->>'tension')::integer,0)));
  v_attraction:=greatest(-5,least(5,coalesce((v_change->>'sexual_attraction')::integer,0)));
  IF p_kind='pair' THEN
    v_target:=(v_change->>'target_character_id')::uuid;
    IF v_char=v_target OR NOT EXISTS(SELECT 1 FROM public.story_characters WHERE story_id=v_story AND character_id=v_target) THEN RAISE EXCEPTION 'Invalid target'; END IF;
    -- Default policy on initial rows is supplied by the existing server helper.
    v_manual:=coalesce((v_change->>'initial_attraction_manual')::boolean,false);
    INSERT INTO public.character_relationships AS r(character_id,target_character_id,trust,affection,tension,sexual_attraction,sexual_attraction_manual,history)
      VALUES(v_char,v_target,greatest(0,50+v_trust),greatest(0,v_affection),greatest(0,v_tension),CASE WHEN v_manual THEN 100 ELSE greatest(0,v_attraction) END,v_manual,v_history)
      ON CONFLICT(character_id,target_character_id) DO UPDATE SET
        trust=CASE WHEN r.trust_manual THEN r.trust ELSE greatest(0,least(100,coalesce(r.trust,0)+v_trust)) END,
        affection=CASE WHEN r.affection_manual THEN r.affection ELSE greatest(0,least(100,coalesce(r.affection,0)+v_affection)) END,
        tension=CASE WHEN r.tension_manual THEN r.tension ELSE greatest(0,least(100,coalesce(r.tension,0)+v_tension)) END,
        sexual_attraction=CASE WHEN r.sexual_attraction_manual THEN r.sexual_attraction ELSE greatest(0,least(100,r.sexual_attraction+v_attraction)) END,
        history=right(concat_ws(chr(10),r.history,v_history),2000),updated_at=now()
      WHERE strpos(coalesce(r.history,''),v_marker)=0;
  ELSIF p_kind='player' THEN
    IF p_player_id IS NULL OR p_player_id<=0 THEN RAISE EXCEPTION 'Invalid player ID'; END IF;
    INSERT INTO public.character_user_relationships AS r(character_id,telegram_user_id,trust,affection,tension,sexual_attraction,relationship,history)
      VALUES(v_char,p_player_id,greatest(0,50+v_trust),greatest(0,v_affection),greatest(0,v_tension),greatest(0,v_attraction),nullif(left(v_change->>'relationship',500),''),v_history)
      ON CONFLICT(character_id,telegram_user_id) DO UPDATE SET
        trust=CASE WHEN r.trust_manual THEN r.trust ELSE greatest(0,least(100,r.trust+v_trust)) END,
        affection=CASE WHEN r.affection_manual THEN r.affection ELSE greatest(0,least(100,r.affection+v_affection)) END,
        tension=CASE WHEN r.tension_manual THEN r.tension ELSE greatest(0,least(100,r.tension+v_tension)) END,
        sexual_attraction=CASE WHEN r.sexual_attraction_manual THEN r.sexual_attraction ELSE greatest(0,least(100,r.sexual_attraction+v_attraction)) END,
        relationship=coalesce(nullif(left(v_change->>'relationship',500),''),r.relationship),
        history=right(concat_ws(chr(10),r.history,v_history),2000),updated_at=now()
      WHERE strpos(coalesce(r.history,''),v_marker)=0;
  ELSE RAISE EXCEPTION 'Invalid relationship kind';
  END IF;
  UPDATE public.story_relationship_plans SET applied_keys=array_append(applied_keys,p_key) WHERE turn_id=p_turn_id AND kind=p_kind;
  RETURN jsonb_build_object('ok',true,'replayed',false);
END;
$rel$;
REVOKE ALL ON FUNCTION public.apply_story_relationship_change(bigint,text,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_story_relationship_change(bigint,text,text,bigint) TO service_role;
COMMIT;
