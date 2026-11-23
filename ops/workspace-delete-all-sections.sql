-- Run once before deploying the Delete actions. This does not delete any records.
begin;
revoke delete on public.clients, public.workspace_leads, public.workspace_tasks,
  public.workspace_content, public.workspace_schedule, public.workspace_attendance,
  public.workspace_urgent, public.user_roles from public, anon, authenticated;
grant delete on public.clients, public.workspace_leads, public.workspace_tasks,
  public.workspace_content, public.workspace_schedule, public.workspace_attendance,
  public.workspace_urgent, public.user_roles to service_role;
notify pgrst, 'reload schema';
commit;
