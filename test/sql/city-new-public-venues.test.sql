-- Uses the positions table and roles installed by city-car.test.sql.
\ir ../../sql/city-new-public-venues.sql

BEGIN;
SET LOCAL ROLE service_role;
DO $test$
DECLARE player_world uuid := '10000000-0000-0000-0000-000000000001';
        destination text;
BEGIN
  INSERT INTO public.bot_city_positions (world_id, location_id)
  VALUES (player_world, 'home')
  ON CONFLICT (world_id) DO UPDATE SET location_id = 'home';

  FOREACH destination IN ARRAY ARRAY['cityhall', 'bank', 'stripclub', 'park']
  LOOP
    UPDATE public.bot_city_positions SET location_id = destination WHERE world_id = player_world;
    IF NOT EXISTS (
      SELECT 1 FROM public.bot_city_positions WHERE world_id = player_world AND location_id = destination
    ) THEN RAISE EXCEPTION 'Location was not persisted: %', destination;
    END IF;
  END LOOP;

  BEGIN
    UPDATE public.bot_city_positions SET location_id = 'unknownvenue' WHERE world_id = player_world;
    RAISE EXCEPTION 'Unexpected arbitrary location accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  IF NOT EXISTS (
    SELECT 1 FROM public.bot_city_positions WHERE world_id = player_world AND location_id = 'park'
  ) THEN RAISE EXCEPTION 'Previous location was lost after validation failure';
  END IF;
END;
$test$;
ROLLBACK;
