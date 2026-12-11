-- Owner-scoped, additive enrollment only: no money, messages, state or stories are changed.
CREATE OR REPLACE FUNCTION public.seed_city_max_assistant(p_world_id uuid,p_owner_telegram_id bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 v_id CONSTANT uuid := '18061db0-feb5-47f2-8b84-e87becd1593b';
 v_existing uuid;
BEGIN
 IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 THEN RAISE EXCEPTION 'World unavailable'; END IF;
 PERFORM 1 FROM public.bot_worlds WHERE id=p_world_id AND owner_chat_id=p_owner_telegram_id::text FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owner unavailable'; END IF;
 SELECT character_id INTO v_existing FROM public.city_world_residents
 WHERE world_id=p_world_id AND profile_key='max-executive-assistant';
 IF v_existing=v_id THEN RETURN v_id; END IF;
 IF v_existing IS NOT NULL OR EXISTS (SELECT 1 FROM public.characters WHERE id=v_id) THEN RAISE EXCEPTION 'Resident ID conflict'; END IF;
 IF EXISTS (SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
      WHERE r.world_id=p_world_id AND lower(btrim(c.name))='кира левина') THEN RAISE EXCEPTION 'Resident name conflict'; END IF;
 IF (SELECT count(*) FROM public.city_world_residents WHERE world_id=p_world_id)>=100 THEN RAISE EXCEPTION 'Resident roster full'; END IF;
 INSERT INTO public.characters(id,name,age,profession,personality,appearance,gender,initiative,behavior_rules,goals,speech_style,owner_telegram_id)
 VALUES(v_id,'Кира Левина','29','Личная секретарша и помощница Макса',
   'Уверенная и собранная, с сухим юмором. С Максом может легко флиртовать по взаимному интересу.',
   'Тёмное каре, бордовая помада, приталенный чёрный жакет, юбка-карандаш и тонкие золотые серьги.',
   'Женский',7,
   'Сверяет только собственные рабочие встречи с Максом, рабочие просьбы жителей и финансирование. Не читает личные сообщения, не проверяет звонки и не отвечает на них за Макса. Не выдаёт заявки за подтверждённые решения, не говорит за Макса и не тратит его деньги. Чужих личных переписок не видит.',
   'Помогать Максу с организацией встреч и городских проектов. После работы жить по собственным планам.',
   'Коротко, конкретно, с сухим юмором; не заменять рабочий ответ флиртом.',p_owner_telegram_id);
 INSERT INTO public.city_world_residents(world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
 VALUES(p_world_id,v_id,'max-executive-assistant',ARRAY[1,2,3,4,5]::smallint[],9,18,'officework','Работает в приёмной Макса');
 RETURN v_id;
END;
$f$;
REVOKE ALL ON FUNCTION public.seed_city_max_assistant(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_city_max_assistant(uuid,bigint) TO service_role;
