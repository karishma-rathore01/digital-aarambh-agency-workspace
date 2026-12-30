-- One short note shown above attendance to everyone. Run once in the Supabase SQL Editor.
-- Safe to run again. Nothing is deleted and no existing table is changed.
begin;
create table if not exists public.workspace_attendance_note (
  singleton boolean primary key default true check (singleton),
  note text not null default '' check (char_length(note) <= 300),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.workspace_attendance_note enable row level security;
revoke all on public.workspace_attendance_note from public, anon, authenticated, service_role;
grant select, insert, update on public.workspace_attendance_note to service_role;
notify pgrst, 'reload schema';
commit;
