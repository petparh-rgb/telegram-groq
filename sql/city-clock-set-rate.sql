-- Operator-only change of pace for one verified game world. No skip/revision.
CREATE OR REPLACE FUNCTION public.set_city_clock_rate_for_owner(
 p_world_id uuid,p_owner_telegram_id bigint,p_expected_rate integer,p_rate integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_clock jsonb;
 v_old integer;
 v_real bigint;
 v_anchor bigint;
 v_city bigint;
BEGIN
 IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 OR p_rate IS NULL OR p_rate NOT IN(4,8,10,12)
 THEN RAISE EXCEPTION 'Invalid clock request'; END IF;
 SELECT s.world_state->'city_clock' INTO v_clock FROM public.bot_world_states s
 JOIN public.bot_worlds w ON w.id=s.world_id
 WHERE s.world_id=p_world_id AND w.owner_chat_id=p_owner_telegram_id::text FOR UPDATE OF s;
 IF NOT FOUND OR jsonb_typeof(v_clock) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Clock unavailable'; END IF;
 v_old := (v_clock->>'rate')::integer;
 IF v_old IS NULL OR v_old NOT IN(4,8,10,12) OR v_old IS DISTINCT FROM p_expected_rate THEN RAISE EXCEPTION 'Clock rate changed'; END IF;
 v_real:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 v_anchor:=(v_clock->>'realAnchorMs')::bigint;
 v_city:=(v_clock->>'cityAnchorMs')::bigint;
 IF v_anchor IS NULL OR v_anchor<0 OR v_anchor>v_real OR v_city IS NULL OR v_city<0
    OR coalesce(v_clock->>'revision','') !~ '^[0-9]+$'
 THEN RAISE EXCEPTION 'Clock anchors unavailable'; END IF;
 IF v_old=p_rate THEN RETURN v_clock; END IF;
 IF NOT coalesce((v_clock->>'paused')::boolean,false)
 THEN v_city:=v_city+(v_real-v_anchor)*v_old; END IF;
 IF v_city>8640000000000000 THEN RAISE EXCEPTION 'Clock out of range'; END IF;
 v_clock:=v_clock||jsonb_build_object('rate',p_rate,'cityAnchorMs',v_city,'realAnchorMs',v_real);
 UPDATE public.bot_world_states
  SET world_state=jsonb_set(world_state,'{city_clock}',v_clock,false),updated_at=clock_timestamp()
 WHERE world_id=p_world_id;
 RETURN v_clock;
END;
$f$;
REVOKE ALL ON FUNCTION public.set_city_clock_rate_for_owner(uuid,bigint,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_city_clock_rate_for_owner(uuid,bigint,integer,integer) TO service_role;
