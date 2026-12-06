CREATE TABLE public.bot_city_positions (
  world_id uuid PRIMARY KEY,
  location_id text NOT NULL,
  CONSTRAINT bot_city_positions_location_id_check CHECK (location_id IN ('home', 'homebathroom'))
);
INSERT INTO public.bot_city_positions VALUES
  ('10000000-0000-0000-0000-000000000001', 'homebathroom');

\ir ../../sql/city-home-toilet.sql

DO $test$
DECLARE
  player_world uuid := '10000000-0000-0000-0000-000000000001';
BEGIN
  IF (SELECT location_id FROM public.bot_city_positions WHERE world_id=player_world) IS DISTINCT FROM 'homebathroom' THEN
    RAISE EXCEPTION 'Existing bathroom position changed';
  END IF;
  UPDATE public.bot_city_positions SET location_id='hometoilet' WHERE world_id=player_world;
  IF NOT FOUND THEN RAISE EXCEPTION 'Failed to save home toilet position'; END IF;
  BEGIN
    UPDATE public.bot_city_positions SET location_id='unknown_zone' WHERE world_id=player_world;
    RAISE EXCEPTION 'Unknown location was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
  IF (SELECT location_id FROM public.bot_city_positions WHERE world_id=player_world) IS DISTINCT FROM 'hometoilet' THEN
    RAISE EXCEPTION 'Invalid move changed stored position';
  END IF;
END;
$test$;
