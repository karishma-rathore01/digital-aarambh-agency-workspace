-- Lets task details (briefs) be saved. Run once in the Supabase SQL Editor. Safe to run again.
-- Only adds one empty column; existing tasks are not changed.
alter table public.workspace_tasks add column if not exists details text;
notify pgrst, 'reload schema';
