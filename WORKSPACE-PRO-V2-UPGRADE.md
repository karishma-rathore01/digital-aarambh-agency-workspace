# Workspace Pro V2 – complete operations redesign

This incremental patch is based on the previous Workspace Pro ZIP (10 Dec 2026).
It adds no dependencies and does not replace Supabase, authentication, Founder PIN,
office-network verification, database records, or existing routes.

## One-time task details database setup (required for saving task briefs)

In the **existing** Lovable project, paste the following instruction into Lovable's editor:

> Add an optional nullable text column named details to the EXISTING public.workspace_tasks table.
> Apply only this additive change: ALTER TABLE public.workspace_tasks ADD COLUMN IF NOT EXISTS details text;
> Preserve every existing row, constraint, status, role, policy, and table grant.
> Do not reset, drop, recreate or migrate any existing data; do not make other changes to the app.
> Keep the existing Supabase project and refresh the PostgREST schema cache after applying.

The old database can still list and create ordinary tasks with no brief.
The editor will give an explicit setup error if attempting to save nonempty details
before the column exists. No previous task is modified by adding the column.
Existing stored status values are retained for historical analytics. The Tasks interface
does not offer To Do, In Progress or Done status controls. The Founder can edit briefs
on existing tasks; members can read briefs on visible assignments and provide a brief
when creating their own task.

## Update your existing Workspace Pro repository (Windows CMD)

1. Download digital-aarambh-workspace-pro-v2.patch into Downloads.
2. Ensure the current repository is clean and already has the previous Workspace Pro upgrade.

```bat
cd /d "C:\Users\welcome\Digitial-Aarambh-Workspace"
git status --short
git pull --ff-only origin main
git apply --check "%USERPROFILE%\Downloads\digital-aarambh-workspace-pro-v2.patch"
git apply "%USERPROFILE%\Downloads\digital-aarambh-workspace-pro-v2.patch"
npm ci
npx tsc --noEmit
npm test
npm run build
npm run dev
```

If the patch check fails, do not force it. It targets the previous Pro code, not the original
pre-Pro source. The full V2 ZIP is suitable for review and fresh copies, but excludes .env.
Keep your real existing Lovable/Supabase configuration.

After reviewing locally, stop the local server and commit:

```bat
git add src WORKSPACE-PRO-V2-UPGRADE.md
git commit -m "Redesign agency operations and add task briefs"
git push origin main
```

Sync/publish in the existing Lovable project. If Lovable's database-only setup creates
another Git commit, sync it with git pull --ff-only before committing your local
changes; do not force push. The task details setup may also be applied after the code upgrade.
No other database change is required.

## Module changes

- All eight module pages share consistent branding, section headers, responsive
  styling and live metrics on the primary records.
- Clients: portfolio card/grid views, search, status filter, collapsible bulk assignment,
  larger client details and notes dialog.
- Sales: priority-client search, follow-up summaries and period-filtered daily reporting.
- Tasks: directory by employee, search titles/client/brief, filter posting date, preselect
  an assignee from their directory, task cards with posting date, due date and brief.
- Calendar: refined grid and record styling, all festival functionality retained.
- Shoots: searchable and filterable production schedule, grid/list modes.
- Attendance: KPI summary and consistent header, retained attendance verification/calendar.
- Team Access: searchable account directory and role counts.
- Team Analytics: professional page header and historical reports retained.

## Validation

Unit and interaction tests are run locally, along with production build and TypeScript checks.
No live accounts or live data were used. The additive database change has not been executed
and must be applied to your own existing project. Office verification behavior is unchanged.
