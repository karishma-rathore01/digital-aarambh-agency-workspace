-- Run once in Supabase SQL Editor AFTER workspace-sales-content-upgrade.sql.
-- Does not remove the legacy workspace_sales_activity or workspace_leads records.
begin;
create table if not exists public.workspace_daily_sales_reports (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete restrict,
  report_date date not null,
  new_calls integer not null default 0 check (new_calls between 0 and 100000),
  interested integer not null default 0 check (interested between 0 and 100000),
  not_interested integer not null default 0 check (not_interested between 0 and 100000),
  no_response integer not null default 0 check (no_response between 0 and 100000),
  details_shared integer not null default 0 check (details_shared between 0 and 100000),
  follow_ups jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint workspace_daily_sales_unique unique (member_id,report_date),
  constraint workspace_daily_followup_array check (jsonb_typeof(follow_ups)='array' and jsonb_array_length(follow_ups) <= 100)
);
create index if not exists workspace_daily_sales_date_idx on public.workspace_daily_sales_reports(report_date desc,member_id);
alter table public.workspace_daily_sales_reports enable row level security;
revoke all on public.workspace_daily_sales_reports from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.workspace_daily_sales_reports to service_role;
notify pgrst,'reload schema';
commit;
