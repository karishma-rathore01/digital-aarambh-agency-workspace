# Office Wi-Fi and redesign update

## Put it live

1. In Supabase, open **SQL Editor**, paste all of `ops/workspace-shared-office-network.sql` and run it once.
   It adds one table and two functions. It deletes nothing, and running it twice is safe.
2. Copy these files over your existing repository, commit and push to `main`. Do not force push.
3. In Lovable, wait for the sync, then **Publish**.
4. On the office Wi-Fi with VPN off, open the published app on a laptop and a phone.
   If either says "Not on office Wi-Fi", choose **Replace with this Wi-Fi** on that device.

The app also works if step 1 is done later. Until then it remembers one address and keeps no history.
The Cloudflare Worker and `OFFICE_VERIFIER_KEY` do not change.

## How it works now

| | Founder | Team member |
|---|---|---|
| Open and use the workspace | From anywhere | From anywhere |
| See the office Wi-Fi status | Yes, with addresses | Yes, without addresses |
| Connect or replace the office Wi-Fi for everyone | Yes | Yes |
| Type the office address, or reuse an old one, from anywhere | Yes, PIN required | No |
| Clock in and clock out | Never | Only on the office Wi-Fi |

- One IPv4 and one IPv6 address are active together. Replacing one leaves the other alone.
- Every replaced network is kept with the name of the person who changed it and the time.

## Limits to know

- A website cannot read a Wi-Fi name. The check compares the office's public internet address.
- Because any member can replace the office Wi-Fi, a member could register their home connection and
  clock in from there. The change shows their name and time in **Previous networks** and the active list.
- If Airtel changes the office address, one person at the office must choose **Replace with this Wi-Fi**.
  A static IP from Airtel avoids this.

## Go back

Restore the previous commit and publish. The latest office address is also saved in the original
table, so the older version keeps working.
