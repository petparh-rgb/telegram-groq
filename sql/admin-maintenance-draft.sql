-- Apply only after testing. No client access or public administrative endpoint.
BEGIN;
CREATE TABLE public.bot_admin_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation text NOT NULL CHECK (operation = 'archive_batch'),
  story_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  result jsonb
);
CREATE INDEX bot_admin_jobs_pending_idx ON public.bot_admin_jobs (created_at,id) WHERE status = 'queued';
ALTER TABLE public.bot_admin_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.bot_admin_jobs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.bot_admin_jobs TO service_role;
GRANT UPDATE (status,started_at,finished_at,result) ON TABLE public.bot_admin_jobs TO service_role;
COMMIT;
