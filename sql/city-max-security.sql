-- Add one original fictional resident in an explicitly owner-scoped world.
-- Does not open an assignment or touch any of the player's funds.
CREATE OR REPLACE FUNCTION public.seed_city_max_security(p_world_id uuid,p_owner_telegram_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $function$
DECLARE
 v_guard uuid;
 v_created boolean := false;
BEGIN
 IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 THEN RAISE EXCEPTION 'World unavailable'; END IF;
 PERFORM 1 FROM public.bot_worlds w WHERE w.id=p_world_id AND w.owner_chat_id=p_owner_telegram_id::text FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owner unavailable'; END IF;
 SELECT r.character_id INTO v_guard FROM public.city_world_residents r
 WHERE r.world_id=p_world_id AND r.profile_key='max-personal-security';
 IF v_guard IS NULL THEN
   IF (SELECT count(*) FROM public.city_world_residents WHERE world_id=p_world_id)>=100 THEN RAISE EXCEPTION 'Resident roster full'; END IF;
   IF EXISTS(SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=p_world_id AND btrim(c.name)='Игорь Белов') THEN RAISE EXCEPTION 'Resident name conflict'; END IF;
   INSERT INTO public.characters(name,age,profession,personality,appearance,gender,initiative,behavior_rules,goals,speech_style,owner_telegram_id)
   VALUES('Игорь Белов','42','Личный охранник Макса',
     'Сдержанный и внимательный. Отделяет то, что установлено, от догадок.',
     'Короткие тёмные волосы, седина у висков, тёмно-синяя куртка.','Мужской',7,
     'Не выдавай предположения за сведения. Суммы, переводы и отчёты по поручениям подтверждаются банковской записью и игровыми событиями.',
     'Работать в охране; вне смены заниматься плаванием.',
     'Отвечает кратко: факт, время, источник. Если сведений нет, говорит прямо.',p_owner_telegram_id)
     RETURNING id INTO v_guard;
   INSERT INTO public.city_world_residents(world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
   VALUES(p_world_id,v_guard,'max-personal-security',ARRAY[1,2,3,4,5,6,0]::smallint[],8,20,'residential','Работает в личной охране Макса');
   v_created := true;
 END IF;
 RETURN jsonb_build_object('guard_id',v_guard,'created',v_created);
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_city_max_security(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_max_security(uuid,bigint) TO service_role;
