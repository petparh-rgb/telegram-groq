-- A single additive work-zone ID, retaining every existing rule.
BEGIN;
LOCK TABLE public.city_world_residents IN ACCESS EXCLUSIVE MODE;
DO $migration$
DECLARE old_name text; old_rule text; new_rule text;
BEGIN
  SELECT c.conname, pg_get_expr(c.conbin,c.conrelid) INTO STRICT old_name, old_rule
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid='public.city_world_residents'::regclass AND c.contype='c'
    AND pg_get_expr(c.conbin,c.conrelid) LIKE '%schedule_location%mallshops%'
    AND pg_get_expr(c.conbin,c.conrelid) LIKE '%schedule_activity%';
  IF strpos(old_rule, '''officework''')=0 THEN
    new_rule := regexp_replace(old_rule,
      $pattern$schedule_location = ANY \(ARRAY\[([^]]*'mallshops'[^]]*)\]\)$pattern$,
      $replace$schedule_location = ANY (ARRAY[\1, 'officework'::text])$replace$);
    IF new_rule=old_rule THEN RAISE EXCEPTION 'Resident schedule allowlist did not match'; END IF;
    EXECUTE format('ALTER TABLE public.city_world_residents DROP CONSTRAINT %I',old_name);
    EXECUTE format('ALTER TABLE public.city_world_residents ADD CONSTRAINT %I CHECK (%s)',old_name,new_rule);
  END IF;
END
$migration$;

-- Explicit, idempotent seed for one owned world; not an observation or story.
CREATE OR REPLACE FUNCTION public.seed_city_civic_profession_residents(p_world_id uuid,p_owner_telegram_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $function$
DECLARE
  v_profile record;
  v_id uuid;
  v_created int := 0;
  v_before int;
  v_from constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
  v_to constant text :=   'abcdefghijklmnopqrstuvwxyzабвгдеежзийклмнопрстуфхцчшщъыьэюя';
BEGIN
  IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 THEN RAISE EXCEPTION 'World unavailable'; END IF;
  PERFORM 1 FROM public.bot_worlds w WHERE w.id=p_world_id AND w.owner_chat_id=p_owner_telegram_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'World unavailable'; END IF;
  SELECT count(*) INTO v_before FROM public.city_world_residents WHERE world_id=p_world_id;
  FOR v_profile IN SELECT * FROM (VALUES
    ('city-police-officer','Павел Крылов',38,'Полицейский','Говорит спокойно и по делу, выслушивает обе стороны, не подозревает жителя без оснований и не объявляет выдуманные происшествия.','Короткие тёмные волосы, сдержанный деловой стиль',7,'cityhall',8,16,'Работает на приёме жителей'),
    ('city-prosecutor','Марина Соколова',42,'Прокурор','Внимательна к доказательствам. Различает обращение, проверку и установленный факт, не разглашает личные сведения и не инициирует дело из слуха.','Каре, строгий светлый жакет',7,'officework',9,17,'Работает с обращениями и документами'),
    ('city-judge','Илья Миронов',50,'Судья','Сдержан и беспристрастен. Не обсуждает исход дел заранее, не ссылается на несуществующие решения и не создаёт конфликт без события.','Седина на висках, тёмный костюм',6,'officework',10,16,'Работает с материалами городского суда'),
    ('city-journalist','Дарья Лебедева',32,'Городской журналист','Любопытна, но проверяет источники. Отделяет подтверждённые публичные события от заявлений и слухов, не пересказывает закрытые разговоры и не выдумывает новости.','Рыжее каре, оливковый плащ, блокнот',8,'officework',10,18,'Работает в редакции городских новостей')
  ) AS p(key,name,age,profession,personality,appearance,initiative,venue,opens,closes,activity)
  LOOP
    IF EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=p_world_id AND profile_key=v_profile.key) THEN CONTINUE; END IF;
    IF v_before+v_created>=100 THEN RAISE EXCEPTION 'Resident roster full'; END IF;
    IF EXISTS(
      SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=p_world_id AND
        lower(translate(btrim(regexp_replace(pg_catalog.normalize(c.name,'NFKC'),'[[:space:]]+',' ','g')),v_from,v_to))
        =lower(translate(v_profile.name,v_from,v_to))
    ) THEN RAISE EXCEPTION 'Resident name conflict: %',v_profile.key; END IF;
    INSERT INTO public.characters(name,age,profession,personality,appearance,initiative,owner_telegram_id)
    VALUES(v_profile.name,v_profile.age::text,v_profile.profession,v_profile.personality,v_profile.appearance,v_profile.initiative,p_owner_telegram_id)
    RETURNING id INTO v_id;
    INSERT INTO public.city_world_residents(world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
    VALUES(p_world_id,v_id,v_profile.key,ARRAY[1,2,3,4,5]::smallint[],
      v_profile.opens::smallint,v_profile.closes::smallint,v_profile.venue,v_profile.activity);
    v_created := v_created + 1;
  END LOOP;
  RETURN jsonb_build_object('total',4,'created',v_created);
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_city_civic_profession_residents(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_civic_profession_residents(uuid,bigint) TO service_role;
COMMIT;
