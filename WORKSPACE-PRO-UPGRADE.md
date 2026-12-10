# Digital Aarambh Workspace Pro

## What's new

- A redesigned responsive sign-in screen and role-aware command centre.
- Live metrics for active clients, open tasks, monthly content and upcoming shoots.
- Automatic IST deadline classifications, sales follow-up alerts and content review counts.
- Task completion visualization and a focused priority queue.
- Overview, people/my day, inbox & leave and reports tabs.
- Grouped sidebar, searchable command menu (Ctrl/Cmd+K), dynamic page labels, dark mode and reduced-motion support.
- Search across client, task, shoot and team records; save/assignment feedback.
- Automatic refresh while the views are visible. Polling requires a valid Founder PIN without extending its inactivity window.
- Existing Supabase modules, routes, RLS, PIN, office verification and data preserved. No schema migration is needed.
- New/changed/recovered passwords require a minimum of 12 characters; existing passwords are unchanged. Configure the same policy in your Supabase dashboard if desired.
- GitHub Actions runs TypeScript, tests and production build on every main push and pull request.

## Update your existing GitHub-connected project (recommended)

The included patch targets the exact uploaded project archive from commit
`f8937721f792cfd53b185270575759023dea4e36`.

On Windows Command Prompt, using your existing repository folder:

```bat
cd /d "C:\Users\welcome\Digitial-Aarambh-Workspace"
git status --short
git pull --ff-only origin main
git apply --check "%USERPROFILE%\Downloads\digital-aarambh-workspace-pro.patch"
git apply "%USERPROFILE%\Downloads\digital-aarambh-workspace-pro.patch"
npm ci
npx tsc --noEmit
npm test
npm run build
npm run dev
```

If your patch is in a different folder, use that path. If git status shows
uncommitted work, protect it before applying the patch. If the check fails,
do not force it; your repository may differ from the uploaded snapshot.

Once you've inspected the workspace locally, stop the development server (Ctrl+C):

```bat
git add .github .gitignore package-lock.json WORKSPACE-PRO-UPGRADE.md src
git diff --cached --stat
git commit -m "Upgrade agency workspace to professional command centre"
git push origin main
```

Your existing Lovable-linked repository syncs the pushed changes back into
Lovable. If your live site requires a manual publish, publish it through
the existing Lovable project. GitHub Pages is not a supported production host
for this application: TanStack Start server functions and private Supabase
credentials require a server runtime. GitHub Actions here validates the code;
it does not automatically deploy to a new hosting provider.

## Full source archive

The complete ZIP is an alternative for review or a fresh local copy.
It excludes .env, installed dependencies, and generated production output.
Keep your existing Lovable-managed environment and deployment configuration.
Do not upload secrets or service role keys to GitHub.

From the extracted project folder run:

```sh
npm ci
npm run dev
```

For a real authenticated workspace use your existing Supabase/Lovable
configuration. The production build can be generated using `npm run build`.
No new dependencies were added to package.json; the npm lockfile pins the
resolved dependencies used in validation.

## Validation

- TypeScript: passed.
- Vitest: 63 tests passed across 10 test files.
- Production build: passed.
- The live Supabase database was not modified or tested with real account credentials.
- Workflow actions are in-app, while the workspace is open; external email,
  WhatsApp or unattended scheduled automation is not configured.

## Rollback

If the upgrade commit is already pushed, revert it with `git revert <upgrade-commit>`
and then `git push origin main`. Do not force push or rewrite Lovable's history.
