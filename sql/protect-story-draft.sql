-- Review and test in staging before applying to production.
BEGIN;
CREATE OR REPLACE FUNCTION public.guard_protected_story_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  protected_id constant text := '65093068-5fc5-4f16-b74a-97b0a6bdda36';
  old_story text;
BEGIN
  IF TG_TABLE_NAME = 'stories' THEN
    old_story := pg_catalog.to_jsonb(OLD)->>'id';
  ELSE
    old_story := pg_catalog.to_jsonb(OLD)->>'story_id';
  END IF;
  IF old_story = protected_id THEN
    RAISE EXCEPTION 'Protected story: deletion is prohibited' USING ERRCODE = '23514';
  END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_protected_story_delete() FROM PUBLIC;
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stories','messages','memories','story_characters','story_fact_archive','calls','story_world_events']
  LOOP
    EXECUTE pg_catalog.format('DROP TRIGGER IF EXISTS guard_protected_story_delete ON public.%I', t);
    EXECUTE pg_catalog.format('CREATE TRIGGER guard_protected_story_delete BEFORE DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_protected_story_delete()', t);
  END LOOP;
END;
$$;
COMMIT;
-- This guard covers row deletion, not TRUNCATE, updates or administrative DDL.
-- Verify normal story continuation and archive maintenance before deployment.
