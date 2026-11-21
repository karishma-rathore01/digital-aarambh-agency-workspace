-- Run once, after reviewing, before deploying the updated app.
-- One-time nonces prevent replay across multiple application server instances.
BEGIN;
CREATE TABLE IF NOT EXISTS public.workspace_office_proof_uses (
  nonce uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.workspace_office_proof_uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_office_proof_uses FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT ON public.workspace_office_proof_uses TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
-- Periodically remove rows older than 48 hours in a trusted admin job.
