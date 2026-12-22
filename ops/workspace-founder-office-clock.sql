-- SUPERSEDED by workspace-shared-office-network.sql. Do not run this again: it let Founders clock in.
begin;

create or replace function public.workspace_office_clock(p_member uuid, p_action text)
returns setof public.workspace_attendance
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_day date := (v_now at time zone 'Asia/Kolkata')::date;
begin
  if not exists (select from public.user_roles where user_id = p_member and role in ('member', 'founder')) then
    return;
  end if;
  if p_action = 'in' then
    insert into public.workspace_attendance as a (member_id, work_date, status, clock_in_at)
    values (p_member, v_day, 'present', v_now)
    on conflict (member_id, work_date) do update
      set clock_in_at = excluded.clock_in_at
      where a.clock_in_at is null and a.clock_out_at is null and a.status in ('present', 'late');
  elsif p_action = 'out' then
    update public.workspace_attendance as a set clock_out_at = greatest(v_now, a.clock_in_at)
      where a.member_id = p_member and a.work_date = v_day and a.clock_in_at is not null
        and a.clock_out_at is null;
  end if;
  return query select a.* from public.workspace_attendance a
    where a.member_id = p_member and a.work_date = v_day;
end;
$$;

revoke all on function public.workspace_office_clock(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.workspace_office_clock(uuid, text) to service_role;
commit;
