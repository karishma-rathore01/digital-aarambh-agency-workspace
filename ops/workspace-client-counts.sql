-- Editable graphics and shoots counts for each client. Run once in the Supabase SQL Editor.
-- Safe to run again. Nothing is deleted and no existing count, note or record is changed.
-- Each column holds the difference between the edited count and the count of real records,
-- so new completed work still adds to an edited count.
begin;
alter table public.workspace_client_notes
  add column if not exists graphics_done_adjust integer not null default 0,
  add column if not exists graphics_total_adjust integer not null default 0,
  add column if not exists shoots_done_adjust integer not null default 0,
  add column if not exists shoots_total_adjust integer not null default 0;
notify pgrst, 'reload schema';
commit;
