-- Joining date and date of birth for each team member. Run once in the Supabase SQL Editor.
-- Safe to run again. Nothing is deleted and no existing table is changed.
begin;
create table if not exists public.workspace_member_details (
  member_id uuid primary key references auth.users(id) on delete cascade,
  joined_on date,
  date_of_birth date,
  updated_at timestamptz not null default now()
);
alter table public.workspace_member_details enable row level security;
revoke all on public.workspace_member_details from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_member_details to service_role;
notify pgrst, 'reload schema';
commit;
