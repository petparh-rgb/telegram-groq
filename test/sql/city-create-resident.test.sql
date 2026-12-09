BEGIN;

-- Add the production columns that the shared resident-registry fixture does not need.
ALTER TABLE public.bot_worlds ADD COLUMN owner_chat_id text;
ALTER TABLE public.characters ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.characters ADD COLUMN owner_telegram_id bigint,
  ADD COLUMN profession text, ADD COLUMN personality text, ADD COLUMN appearance text;
CREATE TABLE public.bot_world_accounts(
  world_id uuid NOT NULL REFERENCES public.bot_worlds(id),
  telegram_user_id bigint NOT NULL UNIQUE,
  PRIMARY KEY(world_id,telegram_user_id)
);
GRANT INSERT ON public.characters TO service_role;
GRANT SELECT,UPDATE ON public.bot_world_accounts TO service_role;
UPDATE public.bot_worlds SET owner_chat_id=CASE WHEN id='10000000-0000-0000-0000-000000000001' THEN '123' ELSE '321' END;
INSERT INTO public.bot_world_accounts VALUES
  ('10000000-0000-0000-0000-000000000001',123),
  ('10000000-0000-0000-0000-000000000001',456),
  ('10000000-0000-0000-0000-000000000002',321);
INSERT INTO public.city_world_residents(world_id,character_id) VALUES
  ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001');

DO $$
DECLARE signature text:='public.create_city_resident(uuid,bigint,bigint,text,integer,text,text,text,text,integer,integer)';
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
  created jsonb;
  character_uuid uuid;
  test_name text;
BEGIN
  -- Alternate authorized Telegram account, still owned inside the same world by its canonical owner.
  created:=public.create_city_resident(w1,123,456,'  Валерия Волкова  ',27,'Повар','Весёлая','Тёмные волосы','cafecounter',9,16);
  IF created->>'name' IS DISTINCT FROM 'Валерия Волкова' THEN RAISE EXCEPTION 'Resident response: %',created; END IF;
  character_uuid:=(created->>'characterId')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.characters WHERE id=character_uuid AND owner_telegram_id=123
    AND age='27' AND name='Валерия Волкова' AND profession='Повар' AND appearance='Тёмные волосы') THEN
    RAISE EXCEPTION 'Wrong linked character';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=w1 AND character_id=character_uuid
    AND schedule_days=ARRAY[0,1,2,3,4,5,6]::smallint[] AND schedule_start=9 AND schedule_end=16
    AND schedule_location='cafecounter' AND schedule_activity='Свои дела' AND profile_key IS NULL)
  THEN RAISE EXCEPTION 'Wrong daily schedule'; END IF;

  IF public.create_city_resident(w1,123,456,'ВАЛЕРИЯ   ВОЛКОВА',27,'','','','cafecounter',9,16)->>'error' IS DISTINCT FROM 'duplicate_name'
    OR public.create_city_resident(w1,123,456,'СОФИЯ',27,'','','','cafecounter',9,16)->>'error' IS DISTINCT FROM 'duplicate_name'
  THEN RAISE EXCEPTION 'Duplicate admitted'; END IF;

  IF public.create_city_resident(w2,123,456,'Чужая',27,'','','','cafecounter',9,16)->>'error' IS DISTINCT FROM 'unavailable'
    OR public.create_city_resident(w2,321,456,'Чужая',27,'','','','cafecounter',9,16)->>'error' IS DISTINCT FROM 'unavailable'
    OR public.create_city_resident(w1,456,456,'Чужая',27,'','','','cafecounter',9,16)->>'error' IS DISTINCT FROM 'unavailable'
  THEN RAISE EXCEPTION 'Foreign owner or actor accepted'; END IF;

  FOREACH test_name IN ARRAY ARRAY['МАКС','Ｍａｘ','М.a-к.с','Máx','μαχ',U&'\200BМакс'] LOOP
    IF public.create_city_resident(w1,123,456,test_name,27,'','','','center',9,16)->>'error' IS DISTINCT FROM 'unavailable'
    THEN RAISE EXCEPTION 'Reserved name: %',test_name; END IF;
  END LOOP;
  IF public.create_city_resident(w1,123,456,'Сумерки',17,'','','','center',9,16)->>'error' IS DISTINCT FROM 'unavailable'
    OR public.create_city_resident(w1,123,456,'Сумерки',27,'','','','clubbar',22,4)->>'error' IS DISTINCT FROM 'unavailable'
    OR public.create_city_resident(w1,123,456,'Сумерки',27,'','','','center',9,9)->>'error' IS DISTINCT FROM 'unavailable'
  THEN RAISE EXCEPTION 'Invalid inputs admitted'; END IF;
  IF EXISTS(SELECT 1 FROM public.characters WHERE name IN ('Чужая','Сумерки')) OR
    (SELECT count(*) FROM public.city_world_residents WHERE world_id=w1)<>2
  THEN RAISE EXCEPTION 'Rejected write created data'; END IF;

  -- Uniqueness is scoped to the roster, not the unrelated world.
  created:=public.create_city_resident(w2,321,321,'Валерия Волкова',42,'','','','residential',8,20);
  IF created->>'name' IS DISTINCT FROM 'Валерия Волкова' OR created->>'characterId'=character_uuid::text
  THEN RAISE EXCEPTION 'Separate world shared the same entity'; END IF;
END $$;

RESET ROLE;
CREATE FUNCTION public.test_reject_city_resident() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN RAISE check_violation USING MESSAGE='synthetic roster write failure'; END $$;
CREATE TRIGGER test_reject_city_resident BEFORE INSERT ON public.city_world_residents FOR EACH ROW
  EXECUTE FUNCTION public.test_reject_city_resident();
SET LOCAL ROLE service_role;
DO $$
DECLARE failed boolean:=false;
BEGIN
  BEGIN
    PERFORM public.create_city_resident('10000000-0000-0000-0000-000000000001',123,456,'Сбой',30,'','','','center',9,16);
  EXCEPTION WHEN check_violation THEN failed:=true;
  END;
  IF NOT failed OR EXISTS(SELECT 1 FROM public.characters WHERE name='Сбой') THEN RAISE EXCEPTION 'Partial resident write'; END IF;
END $$;
RESET ROLE;
DROP TRIGGER test_reject_city_resident ON public.city_world_residents;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  w1 uuid:='10000000-0000-0000-0000-000000000001';
  i integer;
  created jsonb;
BEGIN
  FOR i IN 1..98 LOOP
    created:=public.create_city_resident(w1,123,123,'Житель '||i,25,'','','','gymweights',9,18);
    IF created->>'characterId' IS NULL THEN RAISE EXCEPTION 'Could not fill slot %: %',i,created; END IF;
  END LOOP;
  IF public.create_city_resident(w1,123,123,'Лишний',25,'','','','center',9,18)->>'error' IS DISTINCT FROM 'roster_full'
    OR (SELECT count(*) FROM public.city_world_residents WHERE world_id=w1)<>100
    OR EXISTS(SELECT 1 FROM public.characters WHERE name='Лишний')
  THEN RAISE EXCEPTION 'Cap failed'; END IF;
END $$;
ROLLBACK;
