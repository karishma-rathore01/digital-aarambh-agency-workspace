-- Run once before pushing the associated workspace update.
begin;
create table if not exists public.workspace_client_assignees (
  client_id uuid not null references public.clients(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  primary key (client_id, member_id)
);
create table if not exists public.workspace_task_assignees (
  task_id uuid not null references public.workspace_tasks(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  primary key (task_id, member_id)
);
create index if not exists workspace_client_assignees_member_idx on public.workspace_client_assignees(member_id);
create index if not exists workspace_task_assignees_member_idx on public.workspace_task_assignees(member_id);
-- Preserve all previous single-person assignments.
insert into public.workspace_client_assignees(client_id,member_id)
  select id,assignee_id from public.clients where assignee_id is not null
  on conflict do nothing;
insert into public.workspace_task_assignees(task_id,member_id)
  select id,assignee_id from public.workspace_tasks where assignee_id is not null
  on conflict do nothing;
alter table public.workspace_client_assignees enable row level security;
alter table public.workspace_task_assignees enable row level security;
revoke all on public.workspace_client_assignees, public.workspace_task_assignees from public, anon, authenticated;
grant select,insert,delete on public.workspace_client_assignees, public.workspace_task_assignees to service_role;
alter table public.workspace_urgent add column if not exists is_pinned boolean not null default false;
-- Keep the founder's weekly team dashboard accurate for all assignees, not only the legacy primary assignee.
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
  select a.member_id, (t.completed_at at time zone 'Asia/Kolkata')::date as day, count(*) as n
  from public.workspace_tasks t
  join public.workspace_task_assignees a on a.task_id = t.id
  cross join days_start w
  where t.completed_at >= (w.monday::timestamp at time zone 'Asia/Kolkata')
    and t.completed_at < ((w.monday + 7)::timestamp at time zone 'Asia/Kolkata')
  group by 1, 2
), pending as (
  select a.member_id, jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title,
    'status', t.status, 'date', t.due_on)
    order by t.due_on nulls last, t.created_at, t.id) as items
  from public.workspace_tasks t
  join public.workspace_task_assignees a on a.task_id = t.id
  where t.status <> 'done' group by a.member_id
)
select r.user_id, coalesce(nullif(btrim(p.full_name), ''), p.email, 'Unnamed member'),
  coalesce(pending.items, '[]'::jsonb),
  (select jsonb_agg(jsonb_build_object('date', d.day, 'count', coalesce(c.n, 0)) order by d.day)
   from days d left join counts c on c.day = d.day and c.member_id = r.user_id)
from public.user_roles r
left join public.profiles p on p.id = r.user_id
left join pending on pending.member_id = r.user_id
where r.role = 'member'
order by 2, 1;
$$;
revoke all on function public.workspace_weekly_team_work(integer) from public, anon, authenticated;
grant execute on function public.workspace_weekly_team_work(integer) to service_role;
notify pgrst, 'reload schema';
commit;
