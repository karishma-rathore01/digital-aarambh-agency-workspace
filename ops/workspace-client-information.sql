-- Run once in the existing Supabase SQL Editor before publishing the UI.
-- Adds shared client information without changing existing Founder-only notes.
begin;
alter table public.workspace_client_notes
  add column if not exists info text not null default '';
-- Allows the first information save for clients that have no notes row yet.
alter table public.workspace_client_notes alter column notes set default '';
-- New / existing rows must respect the application field limit.
alter table public.workspace_client_notes
  drop constraint if exists workspace_client_notes_info_length;
alter table public.workspace_client_notes
  add constraint workspace_client_notes_info_length check (char_length(info) <= 4000);
notify pgrst, 'reload schema';
commit;
