-- Run after city-civic-and-park-residents.sql. Expand resident schedules only.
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
    RAISE EXCEPTION 'Apply city-civic-and-park-residents.sql first';
  END IF;
  IF old_rule NOT LIKE '%''stripclub''%' THEN
    new_rule := regexp_replace(old_rule,
      $pattern$schedule_location = ANY \(ARRAY\[([^]]*'mallshops'[^]]*)\]\)$pattern$,
      $replace$schedule_location = ANY (ARRAY[\1, 'stripclub'::text])$replace$);
    IF new_rule=old_rule THEN RAISE EXCEPTION 'Resident schedule allowlist did not match'; END IF;
    EXECUTE format('ALTER TABLE public.city_world_residents DROP CONSTRAINT %I',old_name);
    EXECUTE format('ALTER TABLE public.city_world_residents ADD CONSTRAINT %I CHECK (%s)',old_name,new_rule);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.city_world_residents'::regclass
    AND conname='city_world_residents_stripclub_shift_check') THEN
    ALTER TABLE public.city_world_residents ADD CONSTRAINT city_world_residents_stripclub_shift_check CHECK (
      (schedule_location IS DISTINCT FROM 'stripclub' OR schedule_start>=22 AND (schedule_end>schedule_start OR schedule_end<=6)
        OR schedule_start<6 AND schedule_end>schedule_start AND schedule_end<=6)
      AND (coalesce(profile_key,'') NOT IN ('stripclub-manager','stripclub-bartender','stripclub-dancer-nika','stripclub-dancer-maya')
        OR schedule_location IS NOT DISTINCT FROM 'stripclub')
    );
  END IF;
END
$migration$;

-- Explicit rollout, by trusted operator only. This never seeds all worlds,
-- adopts same-named characters, makes a position observation, or overwrites profiles.
CREATE OR REPLACE FUNCTION public.seed_city_stripclub_staff(p_world_id uuid,p_owner_telegram_id bigint)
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
    ('stripclub-manager','Надежда Воронова',38,'Администратор стрип-клуба','Собранная и тактичная. Объясняет программу, встречает гостей и решает организационные вопросы.','Короткое каштановое каре, тёмный брючный костюм и бордовый платок',8,'stripclub',22,6,'Встречает гостей клуба'),
    ('stripclub-bartender','Арсен Долин',32,'Бармен стрип-клуба','Весёлый и внимательный. Любит экспериментировать с безалкогольными коктейлями и короткими историями о музыке.','Тёмные волосы, белая рубашка, тёмно-бирюзовый жилет и рабочий фартук',7,'stripclub',22,6,'Работает за баром клуба'),
    ('stripclub-dancer-nika','Ника Рубцова',27,'Сценическая танцовщица стрип-клуба','Выразительная, собранная и остроумная. Репетирует джазовую хореографию, любит чёткие движения и легко находит общий язык с коллегами.','Короткое тёмное каре, бордовое закрытое сценическое платье с бахромой',8,'stripclub',22,6,'Работает над сценическим номером'),
    ('stripclub-dancer-maya','Майя Соколова',29,'Сценическая танцовщица стрип-клуба','Спокойная и уверенная. Ставит плавные номера в стиле современного танца, внимательно относится к музыке и свету.','Длинные рыжевато-каштановые волны, чёрно-золотой закрытый сценический костюм с накидкой',8,'stripclub',22,6,'Работает над сценическим номером')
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
      ARRAY[0,1,2,3,4,5,6]::smallint[],
      v_profile.opens::smallint,v_profile.closes::smallint,v_profile.venue,v_profile.activity);
    v_created := v_created + 1;
  END LOOP;
  RETURN jsonb_build_object('total',v_count,'created',v_created);
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_city_stripclub_staff(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_stripclub_staff(uuid,bigint) TO service_role;
COMMIT;
