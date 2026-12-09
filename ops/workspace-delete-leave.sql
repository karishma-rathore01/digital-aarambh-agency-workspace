-- Apply once in Agency Supabase SQL Editor before deploying the app.
-- Founder authorization and PIN are validated in the app server, not by this RPC.
-- Supabase service role only; delete approved attendance atomically with its leave.
begin;
create or replace function public.workspace_delete_leave(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  application public.workspace_leave_requests%rowtype;
  leave_day date;
  attendance_row public.workspace_attendance%rowtype;
begin
  select * into application from public.workspace_leave_requests
    where id = p_id for update;
  if not found then raise exception 'Leave request not found'; end if;

  if application.status = 'approved' then
    -- Inspect and lock all affected attendance rows before deleting anything.
    for leave_day in select generate_series(application.start_date,application.end_date,'1 day'::interval)::date loop
      select * into attendance_row from public.workspace_attendance
        where member_id = application.member_id and work_date = leave_day for update;
      if not found or attendance_row.status <> 'leave'
          or attendance_row.clock_in_at is not null
          or attendance_row.clock_out_at is not null
          or attendance_row.recorded_by is distinct from application.reviewed_by then
        raise exception 'Approved leave attendance was changed; deletion cancelled';
      end if;
    end loop;

    delete from public.workspace_attendance
      where member_id = application.member_id
        and work_date between application.start_date and application.end_date
        and status = 'leave' and clock_in_at is null and clock_out_at is null
        and recorded_by = application.reviewed_by;
    if not found then raise exception 'Approved attendance not found'; end if;
  end if;

  delete from public.workspace_leave_requests where id = p_id;
end;
$$;
revoke all on function public.workspace_delete_leave(uuid) from public,anon,authenticated,service_role;
grant execute on function public.workspace_delete_leave(uuid) to service_role;
notify pgrst, 'reload schema';
commit;
