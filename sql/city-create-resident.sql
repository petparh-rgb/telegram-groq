-- Additive service-only RPC. Apply before enabling the browser/Telegram creator.
BEGIN;
CREATE OR REPLACE FUNCTION public.create_city_resident(
  p_world_id uuid, p_owner_telegram_id bigint, p_actor_telegram_id bigint,
  p_name text, p_age integer, p_profession text, p_personality text, p_appearance text,
  p_location_id text, p_start_hour integer, p_end_hour integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_id uuid;
  v_name text;
  v_name_key text;
  v_reserved text;
  v_from constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯΜΑΚΧЅ';
  v_to constant text :=   'abcdefghijklmnopqrstuvwxyzабвгдеёжзийклмнопрстуфхцчшщъыьэюяμακχѕ';
BEGIN
  IF p_world_id IS NULL OR coalesce(p_owner_telegram_id,0)<=0 OR coalesce(p_actor_telegram_id,0)<=0
    OR p_name IS NULL OR p_age IS NULL OR p_age NOT BETWEEN 18 AND 120
    OR coalesce(p_location_id,'') NOT IN ('residential','center','cafecounter','restaurant','mallshops','reception','gymweights')
    OR p_start_hour IS NULL OR p_start_hour NOT BETWEEN 0 AND 23
    OR p_end_hour IS NULL OR p_end_hour NOT BETWEEN 0 AND 23 OR p_start_hour=p_end_hour
    OR char_length(p_name)>256 OR char_length(coalesce(p_profession,''))>120
    OR char_length(coalesce(p_personality,''))>1000 OR char_length(coalesce(p_appearance,''))>1000
    OR p_name ~ '[[:cntrl:]<>\u200B-\u200F\u202A-\u202E\u2060-\u206F]'
    OR regexp_replace(coalesce(p_profession,'')||coalesce(p_personality,'')||coalesce(p_appearance,''), E'\n', '', 'g')
      ~ '[[:cntrl:]<>\u200B-\u200F\u202A-\u202E\u2060-\u206F]'
  THEN
    RETURN jsonb_build_object('error','unavailable');
  END IF;

  v_name := btrim(regexp_replace(pg_catalog.normalize(p_name,'NFKC'), '[[:space:]]+', ' ', 'g'));
  v_name_key := lower(translate(v_name,v_from,v_to));
  v_reserved := regexp_replace(
    translate(lower(translate(pg_catalog.normalize(v_name,'NFKD'),v_from,v_to)), 'максхcμακχѕ', 'maksxsmakxs'),
    '[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff .''’‐‑-]', '', 'g');
  -- Remove punctuation and accent marks only for the reserved-identity check;
  -- display names and duplicate keys still distinguish names with an accent.
  IF char_length(v_name) NOT BETWEEN 1 AND 64 OR v_reserved IN ('max','maks')
    OR btrim(regexp_replace(v_name,'[[:space:].''’‐‑-]+','','g'))=''
  THEN RETURN jsonb_build_object('error','unavailable'); END IF;

  -- Serialize all roster writes using the same parent row as the registry RPC.
  PERFORM 1 FROM public.bot_worlds w
    WHERE w.id=p_world_id AND w.owner_chat_id=p_owner_telegram_id::text FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;
  PERFORM 1 FROM public.bot_world_accounts a
    WHERE a.world_id=p_world_id AND a.telegram_user_id=p_actor_telegram_id FOR SHARE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unavailable'); END IF;

  IF EXISTS (
    SELECT 1 FROM public.city_world_residents r JOIN public.characters c ON c.id=r.character_id
    WHERE r.world_id=p_world_id
      AND lower(translate(btrim(regexp_replace(pg_catalog.normalize(c.name,'NFKC'), '[[:space:]]+', ' ', 'g')), v_from,v_to))=v_name_key
  ) THEN RETURN jsonb_build_object('error','duplicate_name'); END IF;
  IF (SELECT count(*) FROM public.city_world_residents r WHERE r.world_id=p_world_id)>=100 THEN
    RETURN jsonb_build_object('error','roster_full');
  END IF;

  INSERT INTO public.characters(name,age,profession,personality,appearance,owner_telegram_id)
    VALUES(v_name,p_age::text,coalesce(p_profession,''),coalesce(p_personality,''),coalesce(p_appearance,''),p_owner_telegram_id)
    RETURNING id INTO v_id;

  INSERT INTO public.city_world_residents(world_id,character_id,schedule_days,schedule_start,schedule_end,schedule_location,schedule_activity)
    VALUES(p_world_id,v_id,ARRAY[0,1,2,3,4,5,6]::smallint[],p_start_hour::smallint,p_end_hour::smallint,p_location_id,'Свои дела');

  RETURN jsonb_build_object('characterId',v_id,'name',v_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.create_city_resident(uuid,bigint,bigint,text,integer,text,text,text,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_city_resident(uuid,bigint,bigint,text,integer,text,text,text,text,integer,integer) TO service_role;
COMMIT;
