-- Enables single-record removal through the verified Founder server action.
-- This migration does not delete any data or change row-level security.
begin;

revoke delete on table public.workspace_leads, public.workspace_attendance
  from public, anon, authenticated;
grant delete on table public.workspace_leads, public.workspace_attendance
  to service_role;

notify pgrst, 'reload schema';
commit;
