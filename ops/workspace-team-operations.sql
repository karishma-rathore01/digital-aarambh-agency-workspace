-- Apply once after workspace-mvp.sql. Existing records and sign-in/PIN are preserved.
begin;

alter table public.clients add column assignee_id uuid references auth.users(id) on delete set null;
alter table public.workspace_leads add column assignee_id uuid references auth.users(id) on delete set null;
create index workspace_clients_owner_idx on public.clients (assignee_id);
create index workspace_leads_owner_idx on public.workspace_leads (assignee_id);

create table public.workspace_schedule (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('shoots', 'meetings')),
  title text not null check (length(btrim(title)) between 1 and 160),
  scheduled_on date not null,
  starts_at time,
  location text,
  notes text,
  client_id uuid references public.clients(id) on delete set null,
  assignee_id uuid references auth.users(id) on delete set null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index workspace_schedule_owner_idx on public.workspace_schedule (kind, assignee_id, scheduled_on);

create table public.workspace_attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete cascade,
  work_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'half_day', 'leave', 'holiday')),
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (member_id, work_date)
);

create table public.workspace_urgent (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  due_on date,
  status text not null default 'active' check (status in ('active', 'resolved')),
  created_at timestamptz not null default now()
);

alter table public.workspace_schedule enable row level security;
alter table public.workspace_attendance enable row level security;
alter table public.workspace_urgent enable row level security;
revoke all on public.workspace_schedule, public.workspace_attendance, public.workspace_urgent
  from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_schedule, public.workspace_attendance, public.workspace_urgent
  to service_role;

create function public.workspace_team_work()
returns table (
  member_id uuid, member_name text, open_tasks bigint, overdue_tasks bigint,
  done_tasks bigint, planned_content bigint, upcoming_shoots bigint, upcoming_meetings bigint,
  recent_work jsonb
)
language sql stable
set search_path = ''
as $$
with today as (select (pg_catalog.now() at time zone 'Asia/Kolkata')::date as day),
work as (
  select assignee_id, 'Task'::text as kind, title, status, due_on as due, created_at
    from public.workspace_tasks
  union all
  select assignee_id, 'Content', title, status, scheduled_on, created_at
    from public.workspace_content
  union all
  select assignee_id, case when kind = 'shoots' then 'Shoot' else 'Meeting' end,
         title, status, scheduled_on, created_at
    from public.workspace_schedule
),
counts as (
  select assignee_id,
    count(*) filter (where kind = 'Task' and status <> 'done') as open_tasks,
    count(*) filter (where kind = 'Task' and status <> 'done' and due < today.day) as overdue_tasks,
    count(*) filter (where kind = 'Task' and status = 'done') as done_tasks,
    count(*) filter (where kind = 'Content' and status <> 'published') as planned_content,
    count(*) filter (where kind = 'Shoot' and status = 'scheduled' and due >= today.day) as upcoming_shoots,
    count(*) filter (where kind = 'Meeting' and status = 'scheduled' and due >= today.day) as upcoming_meetings
  from work cross join today
  group by assignee_id
),
ranked as (
  select *, row_number() over (partition by assignee_id order by created_at desc, title) as rank
  from work where assignee_id is not null
),
recent as (
  select assignee_id,
    jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'status', status, 'date', due) order by rank) as items
  from ranked where rank <= 5 group by assignee_id
)
select r.user_id, coalesce(nullif(btrim(p.full_name), ''), p.email, 'Unnamed member'),
  coalesce(c.open_tasks, 0), coalesce(c.overdue_tasks, 0), coalesce(c.done_tasks, 0),
  coalesce(c.planned_content, 0), coalesce(c.upcoming_shoots, 0),
  coalesce(c.upcoming_meetings, 0), coalesce(n.items, '[]'::jsonb)
from public.user_roles r
left join public.profiles p on p.id = r.user_id
left join counts c on c.assignee_id = r.user_id
left join recent n on n.assignee_id = r.user_id
where r.role = 'member'
order by 2, 1
$$;

revoke all on function public.workspace_team_work() from public, anon, authenticated;
grant execute on function public.workspace_team_work() to service_role;
notify pgrst, 'reload schema';
commit;
