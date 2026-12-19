# M3 notes (claims ledger)

M3 closed on 20 Dec after the click-through on `one-atlas-kslt`; step 8 (Remove → Load sample) moved to the M8 checklist below.

## What is in the five tabs

At risk, Library, Evidence, Activity, Settings (with the Load sample card). "Run tripwires now" (M4) and Approve / Reject (M5) are not there yet.

- At risk and Activity only show rows for pages the viewer can see (page titles are read asUser), and At risk masks hidden Jira evidence like the panel does.
- Saving a register entry matches the register again for claims where nobody picked evidence, then re-verifies those and the claims already bound to the entry.
- Evidence stays open to everyone; edits show in Activity.

## Carried forward

- **M5:** the library evidence line is built in the engine as "Approved by {approvedBy} on {date}", where `approvedBy` is an account id and the date is the UTC day. Before approvals exist, render the name with `User` and the date with `localDate`.
- Dates written into Jira work items and Confluence comments are stored text and stay as the UTC day.

## Known gaps

- **No admin restriction on Settings or the register** (brief §5, §24). Settings changes are logged in Activity (who, which keys, old → new). Checked in the docs on 19 Dec:
  - `confluence:globalSettings`: neither the [module page](https://developer.atlassian.com/platform/forge/manifest-reference/modules/confluence-global-settings/) nor the Confluence modules overview says it is admin-only. An [old community thread](https://community.developer.atlassian.com/t/restricting-global-settings-page-to-admins/54424) reports non-admins opening such a page by URL (may be outdated; not tested here).
  - `moduleKey`: listed for [useProductContext](https://developer.atlassian.com/platform/forge/ui-kit/hooks/use-product-context/) (frontend), not in the [resolver context](https://developer.atlassian.com/platform/forge/runtime-reference/forge-resolver/). That page says not every context value is safe for authorisation; [App context security](https://developer.atlassian.com/platform/forge/app-context-security/) says resolver context is.
  - A later fix would be the Confluence-admin check (`/wiki/rest/api/user/current?expand=operations`, scope `read:confluence-user`).
- Register entries can be deleted from the Evidence tab (added after the click-through).
- Diagnostics → "Events by kind" (non-production) compares what is stored with what Activity lists.

## M8 checklist: reset the site right before recording

Carried over from the M3 click-through (step 8 was deferred to here).

- [ ] Settings: save the EU toggle off, then on, and check both rows appear in Activity (not yet observed on the site).

- [ ] Apps → Substantiate → Settings: **Remove sample**, then **Load sample launch**. Check that each message shows item counts, the old page's claims leave At risk, and Activity logs any setting that changed.
- [ ] Remove sample does not cover these; delete them by hand:
  - [ ] the legal work item **TD-3** in Jira;
  - [ ] the test pages **"ISO Certification"** and **"SOC 2 certification"** in Confluence;
  - [ ] the **"ISO 27001 certificate"** register entry (Evidence tab → Delete).
- [ ] Settings changed during testing: "AI checks per day" back to 200, "Copy is aimed at EU consumers" on.
- [ ] Open Activity before filming: events about deleted pages are hidden, but register and settings events from testing stay (there is no way to clear them).
