-- Additive storage only. No existing profile or story is changed.
-- Each character has globally keyed memory/relationships in the legacy schema:
-- a character must not be assigned to two worlds.
CREATE TABLE public.city_world_residents (
  world_id uuid NOT NULL REFERENCES public.bot_worlds(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  profile_key text,
  schedule_days smallint[],
  schedule_start smallint,
  schedule_end smallint,
  schedule_location text,
  schedule_activity text,
  last_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(world_id, character_id),
  UNIQUE(character_id),
  UNIQUE(world_id, profile_key),
  CHECK (profile_key IS NULL OR profile_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  CHECK (
    (schedule_days IS NULL AND schedule_start IS NULL AND schedule_end IS NULL AND schedule_location IS NULL AND schedule_activity IS NULL)
    OR
    (schedule_days IS NOT NULL AND schedule_start IS NOT NULL AND schedule_end IS NOT NULL
       AND schedule_location IS NOT NULL AND schedule_activity IS NOT NULL
       AND array_ndims(schedule_days)=1 AND cardinality(schedule_days) BETWEEN 1 AND 7
       AND array_position(schedule_days,NULL) IS NULL
       AND schedule_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]
       AND cardinality(schedule_days) = (
         (0::smallint=ANY(schedule_days))::integer+(1::smallint=ANY(schedule_days))::integer+
         (2::smallint=ANY(schedule_days))::integer+(3::smallint=ANY(schedule_days))::integer+
         (4::smallint=ANY(schedule_days))::integer+(5::smallint=ANY(schedule_days))::integer+
         (6::smallint=ANY(schedule_days))::integer)
       AND schedule_start BETWEEN 0 AND 23 AND schedule_end BETWEEN 0 AND 23
       AND schedule_start <> schedule_end
       AND schedule_location IN ('nightclub','clubbar','reception','gymweights','cafecounter','restaurant','mallshops','residential','center')
       AND char_length(btrim(schedule_activity)) BETWEEN 1 AND 120
       AND (schedule_location NOT IN ('nightclub','clubbar') OR
            (schedule_start>=22 AND (schedule_end>schedule_start OR schedule_end<=6)) OR
            (schedule_start<6 AND schedule_end>schedule_start AND schedule_end<=6))
    )
  ),
  CHECK (profile_key IS NULL OR schedule_days IS NOT NULL)
);
CREATE INDEX city_world_residents_queue_idx ON public.city_world_residents
  (world_id,last_completed_at ASC NULLS FIRST,character_id);
ALTER TABLE public.city_world_residents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.city_world_residents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.city_world_residents TO service_role;

-- Explicit, existing character IDs only. Do not infer identity from display names.
-- Only service_role may invoke; no automatic adoption or creation.
-- The caller supplies the authorized world's existing roster after review.
CREATE FUNCTION public.register_city_world_residents(p_world_id uuid,p_character_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_world_id IS NULL OR p_character_ids IS NULL OR cardinality(p_character_ids) NOT BETWEEN 1 AND 100
     OR array_ndims(p_character_ids)<>1 OR array_position(p_character_ids,NULL) IS NOT NULL
     OR (SELECT count(DISTINCT id) FROM unnest(p_character_ids) AS ids(id))<>cardinality(p_character_ids) THEN
    RAISE EXCEPTION 'Invalid explicit roster';
  END IF;
  PERFORM 1 FROM public.bot_worlds WHERE id=p_world_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'World not found'; END IF;
  IF (SELECT count(*) FROM public.characters c WHERE c.id=ANY(p_character_ids)
      AND CASE WHEN btrim(coalesce(c.age,'')) ~ '^[0-9]{1,3}$' THEN btrim(c.age)::integer BETWEEN 18 AND 120 ELSE false END
      AND lower(btrim(c.name))<>'макс')<>cardinality(p_character_ids) THEN
    RAISE EXCEPTION 'Unknown or ineligible resident';
  END IF;
  INSERT INTO public.city_world_residents(world_id,character_id)
    SELECT p_world_id,id FROM unnest(p_character_ids) AS ids(id)
    ON CONFLICT(world_id,character_id) DO NOTHING;
  -- The global unique constraint aborts the entire batch if a character
  -- is already registered in another world, even under concurrent imports.
  SELECT count(*) INTO v_count FROM public.city_world_residents
    WHERE world_id=p_world_id AND character_id=ANY(p_character_ids);
  IF v_count<>cardinality(p_character_ids) THEN RAISE EXCEPTION 'Incomplete roster'; END IF;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.register_city_world_residents(uuid,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_city_world_residents(uuid,uuid[]) TO service_role;
