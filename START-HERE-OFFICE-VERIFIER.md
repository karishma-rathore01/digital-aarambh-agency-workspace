> Already set up? Follow [OFFICE-WIFI-UPDATE.md](OFFICE-WIFI-UPDATE.md) instead. This file covers the original Cloudflare setup.

# Digital Aarambh — Office attendance Worker integration

This patch adds a Cloudflare Worker proof flow to existing attendance, without changing PIN/login or historical records.

## Exact deployment order

1. Apply `workspace-cloudflare-office.patch` to the **existing cloned repository**. Do not overwrite the repository with the uploaded ZIP.
2. Review `ops/aarambh-office-verifier.worker.js`. In Cloudflare Workers > aarambh-office-verifier > Edit code, replace `worker.js` with its contents and Deploy. The Worker must retain its existing `OFFICE_VERIFIER_KEY` secret.
3. In Supabase SQL Editor (not CMD), execute only `ops/workspace-cloudflare-office-proof.sql` once. This creates `public.workspace_office_proof_uses` to reject reuse of one-time proofs. It does not erase attendance.
4. In Lovable **server-only Secrets**, `OFFICE_VERIFIER_KEY` must match the Cloudflare Worker secret. Never share it or commit it to GitHub. `OFFICE_VERIFIER_URL` is currently configured but the browser endpoint is explicitly set to the published URL in `src/components/workspace/office-attendance.tsx`.
5. After Worker and SQL are ready, commit and `git push origin main`. Confirm Lovable Git sync, then Publish changes.
6. Connect Founder device to office Wi-Fi, turn off VPN, open https://aarambh-agency-haven.lovable.app, sign in with PIN, use **Office network setup > Recheck network** and **Register current network**. Never register from mobile data.
7. On office Wi-Fi, test member automatic check-in and Clock out; on mobile data, verify attendance writes are blocked. Check that other members cannot see the record, while Founder and record owner can.

## Security model

- A signed challenge is issued by the authenticated Lovable server, bound to user ID, Supabase login session, purpose (`status`, `enroll`, `in`, `out`) and expiry.
- The browser requests a signed proof directly from Cloudflare Worker. The Worker uses Cloudflare visitor IP / edge metadata, rejects Worker-to-Worker forwarding, and signs a 30-second proof.
- The app server checks the HMAC, session, purpose, expiry, and unique proof nonce before approving a network match. Used nonces are recorded in a service-role-only Supabase table. An invalid/missing proof never authorizes an attendance write.
- **This checks public internet egress IP, not SSID or physical presence.** A VPN or another network sharing the same egress IP may pass; dynamic ISP IP changes require Founder to register a new IP. An office-controlled gateway would provide stronger guarantees.
- Cloudflare Workers Free usage limits and runtime availability still apply.

## Validation status

Cloudflare Worker tested locally in simulated edge Requests: origin rejection (403), missing edge metadata rejection (403), valid proof signature (200). Changed TypeScript files passed TypeScript syntax transpilation checks. **Full app build and end-to-end live tests were not run in this environment** because project dependencies could not be installed. Test in Preview and live app before relying on attendance for payroll.

## Rollback

Restore the previous Git commit and publish again. The added proof table can remain unused. Do not remove existing attendance tables or PIN infrastructure.
