BEGIN;

-- Expand the existing 79-location check before enabling the new route.
-- Retain all previously valid positions, including private home subareas.
ALTER TABLE public.bot_city_positions
  DROP CONSTRAINT bot_city_positions_location_id_check,
  ADD CONSTRAINT bot_city_positions_location_id_check
    CHECK (location_id = ANY (ARRAY[
      'home', 'residential', 'park', 'center', 'cafe', 'office',
      'mall', 'gym', 'reception', 'gymlounge', 'restaurant', 'waterfront',
      'nightclub', 'clubfoyer', 'clubcloakroom', 'clubdance', 'clubbar', 'clublounge',
      'clubvip', 'clubhall', 'clubrestroom', 'clubstallone', 'clubstalltwo', 'clubstallthree',
      'homehall', 'homeliving', 'homekitchen', 'homebedroom', 'homebathroom', 'hometoilet',
      'homebalcony', 'resyard', 'resstreet', 'reswalk', 'resparking', 'ressquare',
      'parkalley', 'parkfountain', 'parklake', 'parkbenches', 'parksport', 'parkgarden',
      'parkrestroom', 'centersquare', 'centerstreet', 'centerstop', 'centerparking', 'cafehall',
      'cafecounter', 'cafewindow', 'cafepatio', 'caferestroom', 'officelobby', 'officework',
      'officemeeting', 'officebreak', 'officerestroom', 'mallatrium', 'mallshops', 'mallfood',
      'mallcinema', 'mallparking', 'mallrestroom', 'gymcardio', 'gymweights', 'gymstudio',
      'gymchanging', 'gymshower', 'gymrestroom', 'restlobby', 'resthall', 'restterrace',
      'restbar', 'restroom', 'waterwalk', 'waterpier', 'waterview', 'waterbenches',
      'waterbeach', 'waterrestroom'
    ]::text[]));

COMMIT;
