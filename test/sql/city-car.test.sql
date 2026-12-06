CREATE TABLE public.bot_city_positions (
  world_id uuid PRIMARY KEY REFERENCES public.bot_worlds(id),
  location_id text NOT NULL CHECK (location_id IN ('home','park','mallparking')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.bot_city_positions TO service_role;
\ir ../../sql/city-movement-journal-draft.sql
\ir ../../sql/city-car.sql

BEGIN;
DO $test$
BEGIN
  IF has_function_privilege('anon','public.arrive_city_car(uuid,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','public.arrive_city_car(uuid,uuid)','EXECUTE')
    OR has_table_privilege('authenticated','public.bot_city_cars','UPDATE')
  THEN RAISE EXCEPTION 'Unexpected client grants'; END IF;
END;
$test$;

SET LOCAL ROLE service_role;
DO $test$
DECLARE
  player_world uuid := '10000000-0000-0000-0000-000000000001';
  other_world uuid := '10000000-0000-0000-0000-000000000002';
  trip uuid := 'a0000000-0000-4000-8000-000000000001';
  car public.bot_city_cars;
BEGIN
  INSERT INTO public.bot_city_cars VALUES
    (player_world,'home','driving',2,trip,'gym','mallparking',now()-interval '2 minutes',now()+interval '10 seconds');
  BEGIN
    PERFORM public.arrive_city_car(player_world,trip);
    RAISE EXCEPTION 'Early arrival was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Car trip has not arrived' THEN RAISE; END IF;
  END;
  IF EXISTS(SELECT 1 FROM public.bot_city_positions) THEN RAISE EXCEPTION 'Early arrival wrote a position'; END IF;

  UPDATE public.bot_city_cars SET arrives_at=now()-interval '1 minute' WHERE world_id=player_world;
  SELECT * INTO car FROM public.arrive_city_car(player_world,trip);
  IF car.status <> 'arrived' OR car.parking_id <> 'mallparking' OR car.revision <> 3
    THEN RAISE EXCEPTION 'Arrival did not update the car'; END IF;
  PERFORM public.arrive_city_car(player_world,trip);
  IF (SELECT location_id FROM public.bot_city_positions WHERE world_id=player_world) IS DISTINCT FROM 'mallparking'
    OR (SELECT count(*) FROM public.bot_city_movements WHERE world_id=player_world AND from_location_id='home' AND to_location_id='mallparking') <> 1
    THEN RAISE EXCEPTION 'Arrival failed or duplicated the movement journal'; END IF;
  IF EXISTS(SELECT 1 FROM public.bot_city_positions WHERE world_id=other_world)
    THEN RAISE EXCEPTION 'Arrival touched another world'; END IF;

  UPDATE public.bot_city_positions SET location_id='park' WHERE world_id=player_world;
  UPDATE public.bot_city_cars SET status='driving', parking_id='mallparking', arrival_parking_id='home' WHERE world_id=player_world;
  SELECT * INTO car FROM public.arrive_city_car(player_world,trip);
  IF car.status <> 'parked' OR car.parking_id <> 'mallparking'
    OR (SELECT location_id FROM public.bot_city_positions WHERE world_id=player_world) IS DISTINCT FROM 'park'
    THEN RAISE EXCEPTION 'Position conflict should cancel without moving the player'; END IF;
END;
$test$;
ROLLBACK;
