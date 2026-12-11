-- Fictional resident setup, never a trip or an encounter.
CREATE OR REPLACE FUNCTION public.seed_city_sofia_driver(p_world_id uuid,p_owner_telegram_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $function$
DECLARE
 v_driver uuid;
 v_created boolean := false;
 v_sofia constant uuid := 'a68131a1-65b5-4fcc-a948-6ac7bc136c70';
BEGIN
 IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 THEN RAISE EXCEPTION 'World unavailable'; END IF;
 PERFORM 1 FROM public.bot_worlds w WHERE w.id=p_world_id AND w.owner_chat_id=p_owner_telegram_id::text FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(
   SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
   WHERE r.world_id=p_world_id AND r.character_id=v_sofia AND c.age ~ '^[0-9]{2,3}$' AND c.age::integer BETWEEN 18 AND 120
 ) THEN RAISE EXCEPTION 'Owner or adult Sofia unavailable'; END IF;
 SELECT r.character_id INTO v_driver FROM public.city_world_residents r
 WHERE r.world_id=p_world_id AND r.profile_key='sofia-personal-driver';
 IF v_driver IS NULL THEN
   IF (SELECT count(*) FROM public.city_world_residents WHERE world_id=p_world_id)>=100 THEN RAISE EXCEPTION 'Resident roster full'; END IF;
   IF EXISTS(SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=p_world_id AND btrim(c.name)='Михаил Корнев') THEN RAISE EXCEPTION 'Resident name conflict'; END IF;
   INSERT INTO public.characters(name,age,profession,personality,appearance,gender,initiative,behavior_rules,goals,owner_telegram_id)
   VALUES('Михаил Корнев','36','Личный водитель Софии',
    'Пунктуальный, наблюдательный и с сухим юмором. Спокойно говорит о своём графике и сохраняет такт.',
    'Короткие тёмно-русые волосы, лёгкая щетина, тёмный плащ','Мужской',8,
    'Не навязывайся. Поездка и рабочий разговор не подтверждают флирт, свидание или роман. Можно отказаться от личной встречи. Не придумывай поездки или поступки Макса.',
    'Следить за графиком работы; вне смены гулять, играть в шахматы и выбирать свои встречи.',
    p_owner_telegram_id) RETURNING id INTO v_driver;
   INSERT INTO public.city_world_residents(world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
   VALUES(p_world_id,v_driver,'sofia-personal-driver',ARRAY[1,2,3,4,5]::smallint[],9,17,'residential','Работает водителем, доступен для вызова');
   v_created := true;
 END IF;
 INSERT INTO public.character_relationships(character_id,target_character_id,relationship,trust,affection,tension,sexual_attraction)
 VALUES(v_sofia,v_driver,'Водитель Софии. Есть сильный взаимный интерес; роман или встреча не подтверждены.',57,12,8,96),
 (v_driver,v_sofia,'Рабочие отношения. Есть симпатия; она не означает согласие и не подтверждает роман.',57,12,8,94)
 ON CONFLICT(character_id,target_character_id) DO NOTHING;
 RETURN jsonb_build_object('driver_id',v_driver,'created',v_created);
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_city_sofia_driver(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_sofia_driver(uuid,bigint) TO service_role;
