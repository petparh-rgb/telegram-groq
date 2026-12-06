BEGIN;
DO $$
BEGIN
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.city_visual_assets'::regclass) THEN RAISE EXCEPTION 'Missing RLS'; END IF;
 IF has_table_privilege('anon','public.city_visual_assets','SELECT') OR has_table_privilege('authenticated','public.city_visual_assets','INSERT') THEN RAISE EXCEPTION 'Unsafe catalog grants'; END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE
 w uuid:='10000000-0000-0000-0000-000000000001';
 a uuid:='20000000-0000-0000-0000-000000000001';
 failed boolean;
BEGIN
 INSERT INTO public.city_visual_assets(id,world_id,object_key,sha256,location_id,kind,action,light,viewpoint)
 VALUES(a,w,'scenes/'||a::text||'.png',repeat('a',64),'clubbar','environment','environment','night','standing');
 IF (SELECT approved FROM public.city_visual_assets WHERE id=a) THEN RAISE EXCEPTION 'Automatic approval'; END IF;
 failed:=false;
 BEGIN UPDATE public.city_visual_assets SET object_key='https://invalid/image.png' WHERE id=a; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Unsafe object key'; END IF;
 failed:=false;
 BEGIN UPDATE public.city_visual_assets SET character_ids=ARRAY[a] WHERE id=a; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Neutral frame contains characters'; END IF;
 failed:=false;
 BEGIN UPDATE public.city_visual_assets SET kind='scene',character_ids=ARRAY[a],action='talking' WHERE id=a; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Missing continuity'; END IF;
 UPDATE public.city_visual_assets SET kind='scene',character_ids=ARRAY[a],action='talking',continuity_key='evening_v1' WHERE id=a;
END $$;
ROLLBACK;
