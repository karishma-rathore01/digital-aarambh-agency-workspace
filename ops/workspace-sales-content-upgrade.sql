-- Run once after existing workspace migrations. No existing records are removed.
begin;
create table if not exists public.workspace_sales_activity (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete restrict,
  customer_name text not null check (length(btrim(customer_name)) between 1 and 160),
  contact text,
  activity_date date not null,
  activity text not null check (activity in ('new_call','follow_up','interested','not_interested','no_response','details_shared')),
  remarks text check (char_length(remarks) <= 2000),
  next_follow_up date,
  created_at timestamptz not null default now()
);
create index if not exists workspace_sales_activity_date_idx on public.workspace_sales_activity(activity_date desc, member_id);
alter table public.workspace_sales_activity enable row level security;
revoke all on public.workspace_sales_activity from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.workspace_sales_activity to service_role;
alter table public.workspace_content add column if not exists channels text[];
alter table public.workspace_content add column if not exists content_kind text;
update public.workspace_content
  set channels = array[channel]
  where channels is null;
update public.workspace_content
  set content_kind = case when is_graphic then 'graphic' else 'unclassified' end
  where content_kind is null;
alter table public.workspace_content alter column channels set default array['instagram']::text[];
alter table public.workspace_content alter column content_kind set default 'graphic';
alter table public.workspace_content alter column channels set not null;
alter table public.workspace_content alter column content_kind set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='workspace_content_kind_check') then
    alter table public.workspace_content add constraint workspace_content_kind_check check (content_kind in ('graphic','reel','story','unclassified'));
  end if;
  if not exists (select 1 from pg_constraint where conname='workspace_content_channels_check') then
    alter table public.workspace_content add constraint workspace_content_channels_check check (
      cardinality(channels) between 1 and 5 and
      channels <@ array['instagram','facebook','linkedin','youtube','other']::text[]
    );
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
