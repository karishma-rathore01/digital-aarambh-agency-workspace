-- PHASE 1 FOUNDATION ONLY. Run in AGENCY Supabase fnfmgrpypsoutnunnmcx.
-- Do not run in the Intern Supabase project.
-- A link is created only after manually verifying the person owns both accounts.
-- No login, attendance, task, or existing records are changed by this migration.
begin;
create table if not exists public.workspace_intern_identity_links (
  intern_user_id uuid primary key,
  agency_user_id uuid not null unique references auth.users(id) on delete restrict,
  verified_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
comment on table public.workspace_intern_identity_links is
  'Founder-verified, one-to-one mapping from Intern project auth.users.id to Agency project auth.users.id. Never infer identity from email or equal UUIDs.';
alter table public.workspace_intern_identity_links enable row level security;
revoke all on public.workspace_intern_identity_links from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.workspace_intern_identity_links to service_role;
-- No policies for anon/authenticated. Only trusted Agency server functions using service_role may access it.
notify pgrst, 'reload schema';
commit;
