-- Apply once before publishing this update. No existing tasks or plans are removed.
begin;
alter table public.workspace_tasks
  add column if not exists daily_plan_member_id uuid references auth.users(id) on delete set null,
  add column if not exists daily_plan_date date,
  add column if not exists daily_plan_position integer;
create unique index if not exists workspace_daily_tasks_member_date_position
  on public.workspace_tasks (daily_plan_member_id,daily_plan_date,daily_plan_position);
notify pgrst, 'reload schema';
commit;
