# M3 notes (claims ledger)

## What is in the five tabs

At risk, Library, Evidence, Activity, Settings (with the Load sample card). "Run tripwires now" (M4) and Approve / Reject (M5) are not there yet.

- At risk and Activity only show rows for pages the viewer can see (page titles are read asUser), and At risk masks hidden Jira evidence like the panel does.
- Saving a register entry matches the register again for claims where nobody picked evidence, then re-verifies those and the claims already bound to the entry.
- Evidence stays open to everyone; edits show in Activity.

## Known gaps

- **No admin restriction on Settings or the register** (brief §5, §24). Settings changes are logged in Activity (who, which keys, old → new). Checked in the docs on 19 Dec:
  - `confluence:globalSettings`: neither the [module page](https://developer.atlassian.com/platform/forge/manifest-reference/modules/confluence-global-settings/) nor the Confluence modules overview says it is admin-only. An [old community thread](https://community.developer.atlassian.com/t/restricting-global-settings-page-to-admins/54424) reports non-admins opening such a page by URL (may be outdated; not tested here).
  - `moduleKey`: listed for [useProductContext](https://developer.atlassian.com/platform/forge/ui-kit/hooks/use-product-context/) (frontend), not in the [resolver context](https://developer.atlassian.com/platform/forge/runtime-reference/forge-resolver/). That page says not every context value is safe for authorisation; [App context security](https://developer.atlassian.com/platform/forge/app-context-security/) says resolver context is.
  - A later fix would be the Confluence-admin check (`/wiki/rest/api/user/current?expand=operations`, scope `read:confluence-user`).
- No delete for register entries (not in §11.5); Remove sample deletes only what the loader created.
