-- Add public fitness club locations without changing existing position rows.
BEGIN;
ALTER TABLE public.bot_city_positions DROP CONSTRAINT bot_city_positions_location_id_check;
ALTER TABLE public.bot_city_positions ADD CONSTRAINT bot_city_positions_location_id_check CHECK (location_id IN ('home','residential','park','center','cafe','office','mall','gym','restaurant','waterfront','reception','gymlounge'));
COMMIT;
