-- New table only; no existing story, character or memory rows are modified.
BEGIN;
CREATE TABLE public.bot_city_positions (
  world_id uuid PRIMARY KEY REFERENCES public.bot_worlds(id) ON DELETE CASCADE,
  location_id text NOT NULL CHECK (location_id IN ('home','residential','park','center','cafe','office','mall','gym','restaurant','waterfront')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bot_city_positions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.bot_city_positions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.bot_city_positions TO service_role;
COMMIT;
