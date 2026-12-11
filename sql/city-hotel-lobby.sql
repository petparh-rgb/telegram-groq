-- Only the public hotel lobby needs a player position. No ordinary
-- transition, public presence or model suggestion may enter hotelroom.
BEGIN;
SET LOCAL lock_timeout = '4s';
LOCK TABLE public.bot_city_positions IN ACCESS EXCLUSIVE MODE;
DO $migration$
DECLARE current_rule text;
BEGIN
  SELECT pg_get_expr(c.conbin, c.conrelid) INTO STRICT current_rule
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = 'public.bot_city_positions'::regclass
    AND c.conname = 'bot_city_positions_location_id_check'
    AND c.contype = 'c';
  IF position(quote_literal('hotel') in current_rule) = 0 THEN
    ALTER TABLE public.bot_city_positions DROP CONSTRAINT bot_city_positions_location_id_check;
    EXECUTE format(
      'ALTER TABLE public.bot_city_positions ADD CONSTRAINT bot_city_positions_location_id_check CHECK ((%s) OR location_id = %L)',
      current_rule, 'hotel'
    );
  END IF;
END
$migration$;
COMMIT;
