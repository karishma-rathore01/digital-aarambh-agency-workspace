-- Shared office Wi-Fi: run once in the existing Supabase SQL Editor.
-- Safe to run again. Nothing is deleted: attendance, tasks, clients, PINs and the
-- currently registered office network are all kept, and the current network is imported.
begin;

-- Every office address ever registered. At most one IPv4 and one IPv6 address are active,
-- because phones and laptops on the same Wi-Fi can reach the internet through either one.
create table if not exists public.workspace_office_addresses (
  id uuid primary key default gen_random_uuid(),
  public_ip inet not null,
  active boolean not null default true,
  source text not null check (source in ('wifi', 'manual', 'restored', 'imported')),
  registered_by uuid references auth.users(id) on delete set null,
  registered_at timestamptz not null default now(),
  replaced_at timestamptz
);
create unique index if not exists workspace_office_addresses_one_active_idx
  on public.workspace_office_addresses (family(public_ip)) where active;
create index if not exists workspace_office_addresses_recent_idx
  on public.workspace_office_addresses (registered_at desc);

alter table public.workspace_office_addresses enable row level security;
revoke all on public.workspace_office_addresses from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_office_addresses to service_role;

-- Keep the network that is registered today.
insert into public.workspace_office_addresses (public_ip, source)
select n.public_ip, 'imported' from public.workspace_office_network n
where not exists (select 1 from public.workspace_office_addresses);

-- Replaces only the address of the same type, keeps the old one as history, and mirrors the
-- newest address into the original table so an older app version still works after a rollback.
create or replace function public.workspace_register_office_address(
  p_ip inet, p_user uuid, p_source text
) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('workspace_office_addresses'));
  if not exists (
    select 1 from public.workspace_office_addresses where active and public_ip = p_ip
  ) then
    update public.workspace_office_addresses
      set active = false, replaced_at = pg_catalog.now()
      where active and pg_catalog.family(public_ip) = pg_catalog.family(p_ip);
    insert into public.workspace_office_addresses (public_ip, source, registered_by)
      values (p_ip, p_source, p_user);
  end if;
  insert into public.workspace_office_network (singleton, public_ip) values (true, p_ip)
    on conflict (singleton) do update set public_ip = excluded.public_ip;
end;
$$;
revoke all on function public.workspace_register_office_address(inet, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.workspace_register_office_address(inet, uuid, text) to service_role;

-- Only team members clock in and out. Existing attendance rows are not changed.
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
revoke all on function public.workspace_office_clock(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.workspace_office_clock(uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;
