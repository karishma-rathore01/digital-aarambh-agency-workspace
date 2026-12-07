# Intern Supabase read-only integration (Founder only)

This patch adds a read-only Founder roster and summary. It does NOT replace the intern dashboard, unify credentials for intern users, or move/alter data. The existing Vercel intern dashboard stays running.

Set **server-only** secrets in the Lovable application backend (not in `VITE_` variables, not in GitHub):

- `INTERN_SUPABASE_URL` = `https://zvjhmktheomgmvdhvvbs.supabase.co`
- `INTERN_SUPABASE_SERVICE_ROLE_KEY` = server service-role key of the Intern Supabase project

The service-role credential bypasses Intern RLS. The only server function exposing these records is guarded by the existing Founder role + verified Founder PIN middleware, and only reads intern `profiles`, `intern_details`, `attendance`, and `task_assignments`. Do not expose the key to the browser. Confirm secrets in Lovable are available to TanStack server functions (not just Supabase Edge Functions).

Test: Founder with verified PIN sees `/intern-overview`; unverified Founder, member, and anonymous users receive no intern data; wrong/missing secrets fail closed; Vercel dashboard and both DBs remain unchanged. Inspect network responses for key leaks. This phase does not auto-unify existing intern logins.

Read-only verification only. Do not run any SQL for this patch.
