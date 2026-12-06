BEGIN;
DO $$
BEGIN
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.city_world_residents'::regclass) THEN RAISE EXCEPTION 'RLS missing'; END IF;
 IF has_table_privilege('anon','public.city_world_residents','SELECT') OR has_table_privilege('authenticated','public.city_world_residents','INSERT') OR has_function_privilege('anon','public.register_city_world_residents(uuid,uuid[])','EXECUTE') OR has_function_privilege('authenticated','public.register_city_world_residents(uuid,uuid[])','EXECUTE') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE
 w1 uuid:='10000000-0000-0000-0000-000000000001';
 w2 uuid:='10000000-0000-0000-0000-000000000002';
 a uuid:='20000000-0000-0000-0000-000000000001';
 b uuid:='20000000-0000-0000-0000-000000000002';
 player uuid:='20000000-0000-0000-0000-000000000003';
 invalid uuid:='20000000-0000-0000-0000-000000000004';
 failed boolean;
BEGIN
 IF public.register_city_world_residents(w1,ARRAY[a])<>1 THEN RAISE EXCEPTION 'Registration failed'; END IF;
 IF public.register_city_world_residents(w1,ARRAY[a])<>1 THEN RAISE EXCEPTION 'Replay failed'; END IF;
 IF (SELECT count(*) FROM public.city_world_residents)<>1 THEN RAISE EXCEPTION 'Duplicate'; END IF;
 failed:=false;
 BEGIN PERFORM public.register_city_world_residents(w2,ARRAY[b,a]); EXCEPTION WHEN unique_violation THEN failed:=true; END;
 IF NOT failed OR EXISTS(SELECT 1 FROM public.city_world_residents WHERE world_id=w2) THEN RAISE EXCEPTION 'Cross-world batch not rolled back'; END IF;
 failed:=false;
 BEGIN PERFORM public.register_city_world_residents(w1,ARRAY[b,player]); EXCEPTION WHEN raise_exception THEN failed:=true; END;
 IF NOT failed OR EXISTS(SELECT 1 FROM public.city_world_residents WHERE character_id=b) THEN RAISE EXCEPTION 'Player admitted'; END IF;
 failed:=false;
 BEGIN PERFORM public.register_city_world_residents(w1,ARRAY[invalid]); EXCEPTION WHEN raise_exception THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Invalid age admitted'; END IF;
 IF public.register_city_world_residents(w1,ARRAY[b])<>1 THEN RAISE EXCEPTION 'Second resident failed'; END IF;
 UPDATE public.city_world_residents SET profile_key='roman',schedule_days=ARRAY[1,2,3]::smallint[],schedule_start=9,schedule_end=19,schedule_location='gymweights',schedule_activity='Работа' WHERE character_id=b;
 failed:=false;
 BEGIN UPDATE public.city_world_residents SET schedule_location='gymchanging' WHERE character_id=b; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Private zone admitted'; END IF;
 failed:=false;
 BEGIN UPDATE public.city_world_residents SET schedule_days=NULL WHERE character_id=b; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Partial schedule admitted'; END IF;
 failed:=false;
 BEGIN UPDATE public.city_world_residents SET schedule_days=ARRAY[1,1]::smallint[] WHERE character_id=b; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Duplicate weekdays admitted'; END IF;
 UPDATE public.city_world_residents SET schedule_location='clubbar',schedule_start=22,schedule_end=6 WHERE character_id=b;
 failed:=false;
 BEGIN UPDATE public.city_world_residents SET schedule_end=7 WHERE character_id=b; EXCEPTION WHEN check_violation THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Closed club shift admitted'; END IF;
 IF (SELECT portrait_url FROM public.characters WHERE id=a)<>'original' THEN RAISE EXCEPTION 'Profile mutated'; END IF;
 IF public.register_city_world_residents(w1,ARRAY[b])<>1 OR (SELECT profile_key FROM public.city_world_residents WHERE character_id=b)<>'roman' THEN RAISE EXCEPTION 'Replay overwrote schedule'; END IF;
END $$;
ROLLBACK;
