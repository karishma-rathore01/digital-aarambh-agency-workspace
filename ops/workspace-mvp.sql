-- Run once on the existing workspace. Existing clients, roles and PIN data are reused.
begin;

create table public.workspace_leads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  contact text,
  stage text not null default 'new' check (stage in ('new','contacted','proposal','won','lost')),
  follow_up date,
  created_at timestamptz not null default now()
);

create table public.workspace_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  client_id uuid references public.clients(id) on delete set null,
  assignee_id uuid references auth.users(id) on delete set null,
  due_on date,
  status text not null default 'todo' check (status in ('todo','in_progress','done')),
  created_at timestamptz not null default now()
);

create table public.workspace_content (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 160),
  client_id uuid not null references public.clients(id) on delete restrict,
  assignee_id uuid references auth.users(id) on delete set null,
  scheduled_on date not null,
  channel text not null check (channel in ('instagram','facebook','linkedin','youtube','other')),
  status text not null default 'planned' check (status in ('planned','in_review','approved','published')),
  created_at timestamptz not null default now()
);

create index workspace_tasks_assignee_idx on public.workspace_tasks (assignee_id, due_on);
create index workspace_content_assignee_idx on public.workspace_content (assignee_id, scheduled_on);
create index workspace_content_schedule_idx on public.workspace_content (scheduled_on);
alter table public.workspace_leads enable row level security;
alter table public.workspace_tasks enable row level security;
alter table public.workspace_content enable row level security;
revoke all on public.workspace_leads, public.workspace_tasks, public.workspace_content
  from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_leads, public.workspace_tasks, public.workspace_content
  to service_role;
notify pgrst, 'reload schema';
commit;
