-- Add new public schedule venues. Do not widen any other resident constraint.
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
  IF old_rule NOT LIKE '%''cityhall''%''bank''%''park''%' THEN
    new_rule := regexp_replace(old_rule,
      $pattern$schedule_location = ANY \(ARRAY\[([^]]*'mallshops'[^]]*)\]\)$pattern$,
      $replace$schedule_location = ANY (ARRAY[\1, 'cityhall'::text, 'bank'::text, 'park'::text])$replace$);
    IF new_rule=old_rule THEN RAISE EXCEPTION 'Resident schedule allowlist did not match'; END IF;
    EXECUTE format('ALTER TABLE public.city_world_residents DROP CONSTRAINT %I',old_name);
    EXECUTE format('ALTER TABLE public.city_world_residents ADD CONSTRAINT %I CHECK (%s)',old_name,new_rule);
  END IF;
END
$migration$;

-- Explicit rollout, by trusted operator only. This never seeds all worlds,
-- adopts same-named characters, makes a position observation, or overwrites profiles.
CREATE OR REPLACE FUNCTION public.seed_city_civic_and_park_residents(p_world_id uuid,p_owner_telegram_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $function$
DECLARE
  v_profile record;
  v_id uuid;
  v_count int := 0;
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
    ('city-mayor','Вера Ланская',43,'Мэр города','Собранная, решительная и внимательная к горожанам. Обсуждает благоустройство, собирает обратную связь и отчитывается о проектах.','Короткое каштановое каре, графитовый жакет',8,'cityhall',9,17,'Приём жителей в мэрии'),
    ('city-banker','Константин Мельников',42,'Управляющий игровым банком','Спокойный и наблюдательный. Объясняет экономику простыми словами, не раскрывает чужие счета и не распоряжается деньгами за Макса.','Седина на висках, тёмно-синий костюм',7,'bank',10,17,'Ведёт переговоры в банке'),
    ('city-bank-teller','Ирина Белова',31,'Кассир игрового банка','Дружелюбная, аккуратная и быстрая. Объясняет, где посмотреть баланс и платежи. Никогда не подтверждает чужую операцию вместо клиента.','Светло-русые волосы, светлая блузка',7,'bank',9,18,'Обслуживает клиентов у кассы'),
    ('city-bank-adviser','Матвей Орлов',30,'Консультант игрового банка','Любит ясные примеры и помогает сравнить варианты без давления. Говорит только об игровых услугах.','Очки, короткие тёмные волосы, серый жилет',8,'bank',11,19,'Консультирует в зале'),
    ('night-park-lika','Лика Ветрова',27,'Ведущая ночного радио','Обожает флирт, держит паузу, легко первой начинает разговор и делает остроумный комплимент. Уважает отказ и смену темы. В парке появляется с 22:00 до 06:00 по времени города.','Длинные медные волосы, бордовый жакет',10,'park',22,6,'Знакомится на ночной прогулке'),
    ('night-park-timur','Тимур Северин',30,'Джазовый музыкант','Любит дерзкий флирт и словесную игру. Первым зовёт прогуляться, если замечает взаимный интерес; сразу отступает при отказе. В парке появляется с 22:00 до 06:00 по времени города.','Тёмные кудри, открытая шея, длинное синее пальто',10,'park',22,6,'Знакомится на ночной прогулке')
  ) AS p(key,name,age,profession,personality,appearance,initiative,venue,opens,closes,activity)
  LOOP
    v_count := v_count+1;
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
    VALUES(p_world_id,v_id,v_profile.key,
      CASE WHEN v_profile.venue='park' THEN ARRAY[0,1,2,3,4,5,6]::smallint[] ELSE ARRAY[1,2,3,4,5]::smallint[] END,
      v_profile.opens::smallint,v_profile.closes::smallint,v_profile.venue,v_profile.activity);
    v_created := v_created + 1;
  END LOOP;
  RETURN jsonb_build_object('total',v_count,'created',v_created);
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_city_civic_and_park_residents(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_civic_and_park_residents(uuid,bigint) TO service_role;
COMMIT;
