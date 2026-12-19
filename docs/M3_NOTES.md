# M3 notes (claims ledger)

## What is in the five tabs

At risk, Library, Evidence, Activity, Settings (with the Load sample card). "Run tripwires now" (M4) and Approve / Reject (M5) are not there yet.

- At risk and Activity only show rows for pages the viewer can see (page titles are read asUser), and At risk masks hidden Jira evidence like the panel does.
- Saving a register entry matches the register again for claims where nobody picked evidence, then re-verifies those and the claims already bound to the entry.
- Evidence stays open to everyone; edits show in Activity.

## Known gaps

- **Settings can still be saved by anyone who opens the global page.** A site-admin gate was requested; Forge offers no server-side site-admin check, so it waits for a decision (brief §24).
- No delete for register entries (not in §11.5); Remove sample deletes only what the loader created.
