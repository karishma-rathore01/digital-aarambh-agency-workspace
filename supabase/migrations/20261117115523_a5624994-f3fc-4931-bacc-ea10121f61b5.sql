-- Active = still Founder, same live login session, activity within 15 minutes
create function public.founder_pin_session_active(_user_id uuid, _session_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select _user_id is not null and _session_id is not null
    and exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role = 'founder')
    and exists (select 1 from da_pin.sessions s
      join auth.sessions a on a.id = s.session_id and a.user_id = s.user_id
      where s.session_id = _session_id and s.user_id = _user_id
        and s.last_activity_at > now() - interval '15 minutes'
        and (a.not_after is null or a.not_after > now()));
$$;
revoke execute on function public.founder_pin_session_active(uuid, uuid) from public, anon, authenticated;
grant execute on function public.founder_pin_session_active(uuid, uuid) to service_role;

-- Founder-only data (profiles/roles policies) now also needs a verified PIN for this login
create or replace function public.is_founder()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.founder_pin_session_active(auth.uid(), nullif(auth.jwt() ->> 'session_id', '')::uuid);
$$;

create or replace function public.founder_pin_status(_user_id uuid, _session_id uuid)
returns table (has_pin boolean, verified boolean, locked_until_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from da_pin.credentials c where c.user_id = _user_id),
         public.founder_pin_session_active(_user_id, _session_id),
         (select c.locked_until from da_pin.credentials c
           where c.user_id = _user_id and c.locked_until > now());
$$;

create or replace function public.founder_pin_touch(_user_id uuid, _session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.founder_pin_session_active(_user_id, _session_id) then return false; end if;
  update da_pin.sessions set last_activity_at = now()
    where user_id = _user_id and session_id = _session_id;
  return true;
end; $$;

create or replace function public.founder_pin_mark_verified(_user_id uuid, _session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role = 'founder')
    then raise exception 'Not a Founder'; end if;
  if not exists (select 1 from auth.sessions a where a.id = _session_id and a.user_id = _user_id)
    then raise exception 'Login session not found'; end if;
  update da_pin.credentials set failed_attempts = 0, locked_until = null where user_id = _user_id;
  if not found then raise exception 'Founder PIN is not set'; end if;
  insert into da_pin.sessions (user_id, session_id, last_activity_at)
    values (_user_id, _session_id, now())
    on conflict (user_id, session_id) do update set last_activity_at = excluded.last_activity_at;
  delete from da_pin.sessions
    where user_id = _user_id and last_activity_at <= now() - interval '15 minutes';
end; $$;

create or replace function public.founder_pin_create(_user_id uuid, _pin_hash text, _session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role = 'founder')
    then raise exception 'Not a Founder'; end if;
  insert into da_pin.credentials (user_id, pin_hash) values (_user_id, _pin_hash)
    on conflict (user_id) do nothing;
  if not found then return false; end if;
  perform public.founder_pin_mark_verified(_user_id, _session_id);
  return true;
end; $$;