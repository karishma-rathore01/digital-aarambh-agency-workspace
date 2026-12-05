-- Apply once in Supabase SQL Editor BEFORE deploying the matching app code.
-- Service-role-only tables; the server enforces Founder PIN and member ownership.
begin;
create table public.workspace_daily_plans (
  member_id uuid not null references auth.users(id) on delete cascade,
  work_date date not null,
  tasks jsonb not null check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) between 1 and 20),
  submitted_at timestamptz not null default now(),
  primary key (member_id,work_date)
);
create table public.workspace_member_classifications (
  member_id uuid primary key references auth.users(id) on delete cascade,
  seniority text not null check (seniority in ('lead_member','team_member','intern')),
  department text not null check (department in ('video_editor','web_it_developer','sales_marketing','graphic_designer')),
  updated_at timestamptz not null default now()
);
create table public.workspace_leave_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text not null check (char_length(btrim(reason)) between 5 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  check (end_date >= start_date and end_date <= start_date + 30)
);
create index workspace_leaves_status_idx on public.workspace_leave_requests(status,created_at desc);
create index workspace_leaves_member_idx on public.workspace_leave_requests(member_id,created_at desc);
alter table public.workspace_daily_plans enable row level security;
alter table public.workspace_member_classifications enable row level security;
alter table public.workspace_leave_requests enable row level security;
revoke all on public.workspace_daily_plans,public.workspace_member_classifications,public.workspace_leave_requests from public,anon,authenticated,service_role;
grant select,insert,update on public.workspace_daily_plans,public.workspace_member_classifications,public.workspace_leave_requests to service_role;
-- Review and attendance marking are performed in a single transaction.
-- Only the service role can invoke this; the app server additionally requires Founder + PIN.
create function public.workspace_review_leave(p_id uuid,p_decision text,p_reviewer uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  application public.workspace_leave_requests%rowtype;
  day date;
  old_in timestamptz;
  old_out timestamptz;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'Invalid decision';
  end if;
  select * into application from public.workspace_leave_requests where id=p_id for update;
  if not found or application.status <> 'pending' then
    raise exception 'Leave application is no longer pending';
  end if;
  if p_decision = 'approved' then
    for day in select generate_series(application.start_date,application.end_date,'1 day'::interval)::date loop
      select clock_in_at,clock_out_at into old_in,old_out
      from public.workspace_attendance
      where member_id=application.member_id and work_date=day for update;
      if found and (old_in is not null or old_out is not null) then
        raise exception 'Cannot approve leave over recorded clock times';
      end if;
      insert into public.workspace_attendance(member_id,work_date,status,recorded_by,recorded_at)
      values (application.member_id,day,'leave',p_reviewer,now())
      on conflict (member_id,work_date) do update
      set status='leave',recorded_by=p_reviewer,recorded_at=now()
      where public.workspace_attendance.clock_in_at is null
        and public.workspace_attendance.clock_out_at is null;
      if not found then
        raise exception 'Attendance changed while approving leave';
      end if;
    end loop;
  end if;
  update public.workspace_leave_requests set status=p_decision,reviewed_by=p_reviewer,reviewed_at=now()
  where id=p_id;
end;
$$;
revoke all on function public.workspace_review_leave(uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.workspace_review_leave(uuid,text,uuid) to service_role;
notify pgrst, 'reload schema';
commit;
