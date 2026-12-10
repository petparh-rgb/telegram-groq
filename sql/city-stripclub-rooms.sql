-- Apply before deploying the new interior rooms of the separate strip club.
-- Expand the existing position allowlist, without guessing which earlier
-- location expansions an installation already has. All other restrictions
-- (including NOT NULL, foreign key, RLS and privileges) remain unchanged.
BEGIN;
LOCK TABLE public.bot_city_positions IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE current_rule text;
BEGIN
  SELECT pg_get_expr(c.conbin, c.conrelid) INTO STRICT current_rule
  FROM pg_catalog.pg_constraint c
  WHERE c.conrelid = 'public.bot_city_positions'::regclass
    AND c.conname = 'bot_city_positions_location_id_check'
    AND c.contype = 'c';

  IF current_rule IS NULL THEN
    RAISE EXCEPTION 'City position allowlist is missing';
  END IF;

  ALTER TABLE public.bot_city_positions DROP CONSTRAINT bot_city_positions_location_id_check;
  EXECUTE format(
    'ALTER TABLE public.bot_city_positions ADD CONSTRAINT bot_city_positions_location_id_check CHECK ((%s) OR location_id IN (%L, %L, %L, %L))',
    current_rule, 'stripclubvip', 'stripclubprivate', 'stripclubrestroom', 'stripclubstall'
  );
END
$migration$;
COMMIT;
