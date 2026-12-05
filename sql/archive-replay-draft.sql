-- Apply before deploying replay-aware worker; no historical data is modified.
BEGIN;
CREATE TABLE public.story_fact_archive_replay_state (
  story_id uuid PRIMARY KEY REFERENCES public.stories(id) ON DELETE CASCADE,
  last_processed_created_at timestamptz NOT NULL,
  last_processed_message_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.story_fact_archive_replay_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.story_fact_archive_replay_state FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.story_fact_archive_replay_state TO service_role;
ALTER TABLE public.bot_admin_jobs DROP CONSTRAINT bot_admin_jobs_operation_check;
ALTER TABLE public.bot_admin_jobs ADD CONSTRAINT bot_admin_jobs_operation_check CHECK (operation IN ('archive_batch','archive_replay_batch'));
COMMIT;
