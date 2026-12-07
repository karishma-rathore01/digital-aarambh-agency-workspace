# Digital Aarambh Unified Workspace — Phase 1: identity foundation

## Verified project IDs
- Agency (canonical login and attendance): `fnfmgrpypsoutnunnmcx` (Lovable / TanStack Start).
- Intern (original dashboard/data): `zvjhmktheomgmvdhvvbs` (Vercel / React Router + Express).

## Why this phase must come first
The existing Agency attendance, daily plans and leave tables reference **Agency Supabase `auth.users.id`**. The Intern app has its **own auth users** and independent `attendance` table. Comparing email addresses or UUID strings cannot safely establish who owns both accounts.

The migration `workspace-intern-identity-links.sql` creates an **empty, private one-to-one mapping**. No identity is automatically linked; no existing attendance is moved or overwritten. A future server-side Founder+PIN-only workflow must manually verify each mapping, check both accounts, and write a link using the Agency service-role client. Do not add mappings directly just because emails match.

## Agreed final design (not yet implemented)
1. Lovable hosts the main homepage; one combined roster, not separate member/intern management sections.
2. Two options launch the **complete existing** Agency and Intern dashboards, not an iframe or basic summary.
3. All users sign in with Agency Supabase Auth; Founder PIN remains required for Founder-only data.
4. The **Agency attendance system** becomes the single write source for clock-in/out, office-network checks, daily work and leave. Intern attendance history requires conflict reconciliation and a reviewed migration; no dual writes.
5. Intern's existing React Router + Express interface/API needs adaptation to the Lovable TanStack backend, with service-role secrets only in the server runtime and Founder/member/intern authorization enforced server-side.

## Deployment order
1. Backups done — separately confirmed by owner.
2. Apply migration **to Agency project only**. It is safe with zero mappings.
3. Implement Founder+PIN-protected identity review, account invitations/reset for interns, and mapping workflow.
4. Test shared attendance (office proof, one clock-in/out per person per date, leaves, previous-day history) with test accounts.
5. Adapt and integrate original Intern UI and its API; verify one login and role isolation.
6. Switch production intern attendance writes **only after** mapping + historical reconciliation + rollback testing.
7. Make the combined main dashboard the post-login landing page. Do not retire Vercel until parity is verified.

## Security and limitations
- The legacy `service_role` credentials must never be committed, logged, or returned to browsers.
- The earlier read-only Intern Supabase integration returned `INTERN_PROFILES_QUERY_FAILED` (HTTP 401 in API logs); resolve and retest the read connection before building cross-project features. This SQL migration will **not** fix that 401.
- This phase is **not** single sign-on, shared attendance, or the full Intern dashboard integration. Those are subsequent implementation tasks.
