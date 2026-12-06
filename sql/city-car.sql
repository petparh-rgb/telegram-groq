BEGIN;

CREATE TABLE public.bot_city_cars (
  world_id uuid PRIMARY KEY REFERENCES public.bot_worlds(id) ON DELETE CASCADE,
  parking_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('parked','seated','driving','arrived')),
  revision integer NOT NULL CHECK (revision > 0),
  trip_id uuid,
  destination_id text,
  arrival_parking_id text,
  started_at timestamptz,
  arrives_at timestamptz,
  CHECK (
    (status IN ('parked','seated') AND trip_id IS NULL AND destination_id IS NULL
      AND arrival_parking_id IS NULL AND started_at IS NULL AND arrives_at IS NULL)
    OR
    (status IN ('driving','arrived') AND trip_id IS NOT NULL AND destination_id IS NOT NULL
      AND arrival_parking_id IS NOT NULL AND started_at IS NOT NULL AND arrives_at IS NOT NULL
      AND arrives_at > started_at)
  )
);
ALTER TABLE public.bot_city_cars ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bot_city_cars FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.bot_city_cars TO service_role;

CREATE FUNCTION public.arrive_city_car(p_world_id uuid, p_trip_id uuid)
RETURNS public.bot_city_cars
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  car public.bot_city_cars;
  actual_position text;
BEGIN
  SELECT * INTO car FROM public.bot_city_cars WHERE world_id=p_world_id FOR UPDATE;
  IF NOT FOUND OR car.trip_id IS DISTINCT FROM p_trip_id THEN
    RAISE EXCEPTION 'Unknown car trip';
  END IF;
  IF car.status='arrived' THEN RETURN car; END IF;
  IF car.status<>'driving' OR car.arrives_at>now() THEN
    RAISE EXCEPTION 'Car trip has not arrived';
  END IF;

  INSERT INTO public.bot_city_positions(world_id, location_id, updated_at)
    VALUES(p_world_id, car.parking_id, now()) ON CONFLICT(world_id) DO NOTHING;
  SELECT location_id INTO actual_position FROM public.bot_city_positions
    WHERE world_id=p_world_id FOR UPDATE;
  IF actual_position IS DISTINCT FROM car.parking_id THEN
    -- An external position change invalidates the trip. Keep the vehicle at
    -- its departure parking and leave the player's actual position alone.
    UPDATE public.bot_city_cars SET status='parked', revision=revision+1,
      trip_id=NULL, destination_id=NULL, arrival_parking_id=NULL, started_at=NULL, arrives_at=NULL
      WHERE world_id=p_world_id RETURNING * INTO car;
    RETURN car;
  END IF;
  UPDATE public.bot_city_positions SET location_id=car.arrival_parking_id, updated_at=now()
    WHERE world_id=p_world_id;
  UPDATE public.bot_city_cars
    SET status='arrived', parking_id=arrival_parking_id, revision=revision+1
    WHERE world_id=p_world_id RETURNING * INTO car;
  RETURN car;
END;
$$;
REVOKE ALL ON FUNCTION public.arrive_city_car(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arrive_city_car(uuid,uuid) TO service_role;

COMMIT;
