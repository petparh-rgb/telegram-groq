BEGIN;
ALTER TABLE public.bot_worlds ADD COLUMN owner_chat_id text;
ALTER TABLE public.characters ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.characters ADD COLUMN owner_telegram_id bigint,
  ADD COLUMN profession text, ADD COLUMN personality text, ADD COLUMN appearance text, ADD COLUMN initiative integer;
GRANT INSERT ON public.characters TO service_role;
UPDATE public.bot_worlds SET owner_chat_id=CASE WHEN id='10000000-0000-0000-0000-000000000001' THEN '123' ELSE '321' END;
INSERT INTO public.city_world_residents(world_id,character_id) VALUES
  ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001');

DO $$
DECLARE signature text:='public.seed_city_stripclub_staff(uuid,bigint)';
BEGIN
  IF has_function_privilege('anon',signature,'EXECUTE')
    OR has_function_privilege('authenticated',signature,'EXECUTE')
    OR NOT has_function_privilege('service_role',signature,'EXECUTE')
    OR (SELECT prosecdef FROM pg_proc WHERE oid=signature::regprocedure)
  THEN RAISE EXCEPTION 'Invalid execution grants or privilege elevation'; END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  w1 uuid:='10000000-0000-0000-0000-000000000001';
  w2 uuid:='10000000-0000-0000-0000-000000000002';
  blocked boolean;
  collision_id uuid;
BEGIN
  BEGIN
    PERFORM public.seed_city_stripclub_staff(w1,321);
    blocked:=false;
  EXCEPTION WHEN raise_exception THEN blocked:=true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Foreign owner admitted'; END IF;

  INSERT INTO public.characters(name,age) VALUES('  НИКА   РУБЦОВА  ','29') RETURNING id INTO collision_id;
  INSERT INTO public.city_world_residents(world_id,character_id) VALUES(w1,collision_id);
  BEGIN
    PERFORM public.seed_city_stripclub_staff(w1,123);
    blocked:=false;
  EXCEPTION WHEN raise_exception THEN blocked:=true;
  END;
  IF NOT blocked OR EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=w1 AND profile_key IS NOT NULL)
    THEN RAISE EXCEPTION 'Collision caused partial insert'; END IF;
  DELETE FROM public.city_world_residents WHERE world_id=w1 AND character_id=collision_id;

  IF public.seed_city_stripclub_staff(w1,123) IS DISTINCT FROM '{"total":4,"created":4}'::jsonb
    OR public.seed_city_stripclub_staff(w1,123) IS DISTINCT FROM '{"total":4,"created":0}'::jsonb
    THEN RAISE EXCEPTION 'Seed is not idempotent'; END IF;
  IF (SELECT count(*) FROM public.city_world_residents WHERE world_id=w1)<>5
    OR EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=w2)
    OR NOT EXISTS(SELECT 1 FROM public.characters WHERE id='20000000-0000-0000-0000-000000000001' AND portrait_url='original')
    THEN RAISE EXCEPTION 'Old roster changed or second world modified'; END IF;
  IF (SELECT count(*) FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=w1 AND r.schedule_location='stripclub' AND r.schedule_start=22 AND r.schedule_end=6
      AND c.owner_telegram_id=123 AND c.age::int>=25)<>4
    THEN RAISE EXCEPTION 'New resident schedule or profile invalid'; END IF;
  IF (SELECT count(*) FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=w1 AND r.schedule_location='stripclub' AND c.profession LIKE 'Сценическая танцовщица%')<>2
    THEN RAISE EXCEPTION 'Expected two adult dancers'; END IF;
  BEGIN
    UPDATE public.city_world_residents SET schedule_location='nightclub' WHERE world_id=w1 AND profile_key='stripclub-manager';
    blocked:=false;
  EXCEPTION WHEN check_violation THEN blocked:=true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Staff escaped to another venue'; END IF;
  BEGIN
    UPDATE public.city_world_residents SET schedule_start=21 WHERE world_id=w1 AND profile_key='stripclub-manager';
    blocked:=false;
  EXCEPTION WHEN check_violation THEN blocked:=true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Shift started before venue opening'; END IF;
  BEGIN
    UPDATE public.city_world_residents SET schedule_end=7 WHERE world_id=w1 AND profile_key='stripclub-manager';
    blocked:=false;
  EXCEPTION WHEN check_violation THEN blocked:=true;
  END;
  IF NOT blocked THEN RAISE EXCEPTION 'Shift extended beyond venue closing'; END IF;
END $$;
ROLLBACK;
