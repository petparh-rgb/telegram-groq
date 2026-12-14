-- Deployed only to the owner's City. Register a fictional resident; do not touch the live clock, roles, finances, or relations.
DO $seed$
DECLARE
 v_world constant uuid := 'd6fa98a8-6e95-4c4d-aee0-c7ef35d40401';
 v_person constant uuid := '0ca79fba-9f4f-4b1f-b8c3-7ac530d9771d';
 v_owner bigint;
BEGIN
 SELECT w.owner_chat_id::bigint INTO STRICT v_owner FROM public.bot_worlds w WHERE w.id=v_world FOR UPDATE;
 IF v_owner IS NULL OR v_owner<=0 THEN RAISE EXCEPTION 'Missing City owner'; END IF;
 IF EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=v_world AND
   ((profile_key='city-independent-challenger' AND character_id<>v_person) OR
    (character_id=v_person AND profile_key<>'city-independent-challenger'))) THEN RAISE EXCEPTION 'Candidate roster conflict'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=v_world AND character_id=v_person)
    AND (SELECT count(*) FROM public.city_world_residents WHERE world_id=v_world)>=100 THEN
   RAISE EXCEPTION 'City roster is full';
 END IF;
 INSERT INTO public.characters(id,name,age,profession,personality,appearance,gender,initiative,behavior_rules,goals,owner_telegram_id)
 VALUES(v_person,'Виктор Гранов','48','Владелец строительной компании «Гранов Девелопмент»',
  'Ведёт жёсткие переговоры, уверен в себе, любит публичные дебаты. Спорит о бюджете, как о деловом плане.',
  'Седеющие виски, светлый плащ, тёмный деловой костюм','Мужской',8,
  'Независимый соперник мэра. Не входил в мэрию, не имеет близких связей с Софией или Максом. Различай свою предвыборную риторику и доказанные сделки. Не придумывай действия Макса, итоги выборов или финансирование.',
  'Выиграть выборы под лозунгом независимости мэрии от Макса; после победы отвечать за результаты собственной программы.',
  v_owner)
 ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.characters WHERE id=v_person AND owner_telegram_id=v_owner AND name='Виктор Гранов')
 THEN RAISE EXCEPTION 'Candidate identity conflict'; END IF;
 INSERT INTO public.city_world_residents(world_id,character_id,profile_key,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
 VALUES(v_world,v_person,'city-independent-challenger',ARRAY[1,2,3,4,5]::smallint[],9,18,'center','Управляет строительной компанией')
 ON CONFLICT (world_id, character_id) DO NOTHING;
END
$seed$;
