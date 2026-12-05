-- Record only confirmed changes to the player's city position.
BEGIN;
CREATE TABLE public.bot_city_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  world_id uuid NOT NULL REFERENCES public.bot_worlds(id) ON DELETE CASCADE,
  from_location_id text NOT NULL,
  to_location_id text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_location_id <> to_location_id)
);
CREATE INDEX bot_city_movements_world_recent_idx ON public.bot_city_movements(world_id, occurred_at DESC, id DESC);
ALTER TABLE public.bot_city_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.bot_city_movements FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.bot_city_movements TO service_role;
REVOKE ALL ON SEQUENCE public.bot_city_movements_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE public.bot_city_movements_id_seq TO service_role;

CREATE FUNCTION public.record_city_movement() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE previous_location text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    previous_location := 'home';
  ELSE
    previous_location := OLD.location_id;
  END IF;
  IF previous_location IS DISTINCT FROM NEW.location_id THEN
    INSERT INTO public.bot_city_movements(world_id, from_location_id, to_location_id, occurred_at)
    VALUES (NEW.world_id, previous_location, NEW.location_id, NEW.updated_at);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_city_movement() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_city_movement() TO service_role;
CREATE TRIGGER record_city_movement_after_write
AFTER INSERT OR UPDATE OF location_id ON public.bot_city_positions
FOR EACH ROW EXECUTE FUNCTION public.record_city_movement();
COMMIT;
