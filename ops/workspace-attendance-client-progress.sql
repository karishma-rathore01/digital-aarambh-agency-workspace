-- Apply after Team Operations and Founder Submissions. No existing records are deleted.
begin;

alter table public.workspace_attendance
  add column if not exists clock_in_at timestamptz,
  add column if not exists clock_out_at timestamptz;

-- Enrollment is handled by the server after verifying the Founder PIN.
create table if not exists public.workspace_office_network (
  singleton boolean primary key default true check (singleton),
  public_ip inet not null
);
alter table public.workspace_office_network enable row level security;
revoke all on public.workspace_office_network from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_office_network to service_role;

create or replace function public.workspace_office_clock(p_member uuid, p_action text)
returns setof public.workspace_attendance
language plpgsql
set search_path = ''
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_day date := (v_now at time zone 'Asia/Kolkata')::date;
begin
  if not exists (select from public.user_roles where user_id = p_member and role = 'member') then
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

alter table public.workspace_tasks add column if not exists completed_at timestamptz;
create or replace function public.workspace_stamp_task_completion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'INSERT' then
    new.completed_at := statement_timestamp();
  elsif old.status <> 'done' then
    new.completed_at := statement_timestamp();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;
drop trigger if exists workspace_stamp_task_completion on public.workspace_tasks;
create trigger workspace_stamp_task_completion before insert or update on public.workspace_tasks
  for each row execute function public.workspace_stamp_task_completion();

create index if not exists workspace_tasks_completion_idx
  on public.workspace_tasks (completed_at, assignee_id) where completed_at is not null;

create or replace function public.workspace_weekly_team_work(p_weeks_ago integer)
returns table (member_id uuid, member_name text, pending_work jsonb, completed_by_day jsonb)
language sql stable set search_path = ''
as $$
with days_start as (
  select date_trunc('week', now() at time zone 'Asia/Kolkata')::date
    - 7 * greatest(0, least(coalesce(p_weeks_ago, 0), 12)) as monday
), days as (
  select monday + i as day from days_start cross join generate_series(0, 6) as g(i)
), counts as (
  select t.assignee_id, (t.completed_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
  from public.workspace_tasks t cross join days_start w
  where t.completed_at >= (w.monday::timestamp at time zone 'Asia/Kolkata')
    and t.completed_at < ((w.monday + 7)::timestamp at time zone 'Asia/Kolkata')
  group by 1, 2
), pending as (
  select assignee_id, jsonb_agg(jsonb_build_object('id', id, 'title', title, 'status', status, 'date', due_on)
    order by due_on nulls last, created_at, id) as items
  from public.workspace_tasks where status <> 'done' and assignee_id is not null group by assignee_id
)
select r.user_id, coalesce(nullif(btrim(p.full_name), ''), p.email, 'Unnamed member'),
  coalesce(pending.items, '[]'::jsonb),
  (select jsonb_agg(jsonb_build_object('date', d.day, 'count', coalesce(c.n, 0)) order by d.day)
   from days d left join counts c on c.day = d.day and c.assignee_id = r.user_id)
from public.user_roles r
left join public.profiles p on p.id = r.user_id
left join pending on pending.assignee_id = r.user_id
where r.role = 'member'
order by 2, 1;
$$;

create table if not exists public.workspace_client_notes (
  client_id uuid primary key references public.clients(id) on delete cascade,
  notes text not null check (length(notes) <= 2000)
);
alter table public.workspace_client_notes enable row level security;
revoke all on public.workspace_client_notes from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_client_notes to service_role;
alter table public.workspace_content add column if not exists is_graphic boolean not null default false;

create index if not exists workspace_content_graphics_client_idx
  on public.workspace_content (client_id, status) where is_graphic;
create index if not exists workspace_schedule_client_shoots_idx
  on public.workspace_schedule (client_id, status) where kind = 'shoots';

revoke all on function public.workspace_office_clock(uuid, text),
  public.workspace_stamp_task_completion(), public.workspace_weekly_team_work(integer)
  from public, anon, authenticated;
grant execute on function public.workspace_office_clock(uuid, text), public.workspace_weekly_team_work(integer)
  to service_role;

notify pgrst, 'reload schema';
commit;
