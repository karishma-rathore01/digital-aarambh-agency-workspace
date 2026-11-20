-- Apply once after Team Operations.
begin;
create table public.workspace_founder_submissions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('work_update','client','sales','shoot','meeting','other')),
  title text not null check (length(btrim(title)) between 1 and 160),
  details text not null check (length(btrim(details)) between 1 and 4000),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index workspace_submissions_inbox_idx on public.workspace_founder_submissions (created_at desc, id desc);
alter table public.workspace_founder_submissions enable row level security;
revoke all on public.workspace_founder_submissions from public, anon, authenticated, service_role;
grant select, insert on public.workspace_founder_submissions to service_role;
grant update (reviewed_at) on public.workspace_founder_submissions to service_role;

create function public.workspace_submission_counts()
returns table(member_id uuid, pending bigint, reviewed bigint)
language sql stable set search_path = ''
as $$
  select s.member_id, count(*) filter (where s.reviewed_at is null),
    count(*) filter (where s.reviewed_at is not null)
  from public.workspace_founder_submissions s
  where s.member_id is not null
  group by s.member_id
$$;
revoke all on function public.workspace_submission_counts() from public, anon, authenticated;
grant execute on function public.workspace_submission_counts() to service_role;
notify pgrst, 'reload schema';
commit;
