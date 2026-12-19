# M3 notes (claims ledger)

## What is in the five tabs

At risk, Library, Evidence, Activity, Settings (with the Load sample card). "Run tripwires now" (M4) and Approve / Reject (M5) are not there yet.

- At risk and Activity only show rows for pages the viewer can see (page titles are read asUser), and At risk masks hidden Jira evidence like the panel does.
- Saving a register entry re-verifies the claims already bound to it (the reverse index).

## Known gaps

- **New evidence is not picked up by Re-verify.** A claim bound to nothing stays "No evidence found" after you add a matching entry: Re-verify works from stored bindings, and "Check again" on an unchanged page only re-verifies for 24 hours (§10.7). Today: use Change evidence → Register on the claim, or edit the page. Possible fix: on evidence save, re-run register binding for claims that have no user choice.
- **No permission check on Settings or the register.** Anyone who can open the global page can change settings and evidence; the brief doesn't define an admin gate.
- No delete for register entries (not in §11.5); Remove sample deletes only what the loader created.
