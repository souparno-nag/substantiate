# M2 notes (page experience)

## Decisions (also in brief §7.4 and §24)

- **Jira evidence is read asApp** when verifying or re-verifying (check consumer, Re-verify, Change evidence save, evidence edits), so a stored verdict never depends on who clicked. The Change evidence Jira search, visibility checks, page reads and edits, and the legal work item run **asUser**.
- **Visibility masking:** each time a card is shown, the Jira issues and projects behind its evidence lines are checked as the viewer. If any is hidden, those lines say "Evidence in a project you can't view.", the reason becomes "Based on evidence in a project you can't view.", and the suggested wording is withheld (it can carry a date from hidden evidence), so Apply wording is not offered. The verdict stays. Pinned comments and legal work items are built from the masked card.
- **No manifest change, no new scope, no migration.** Truncation, why basic mode ran and the cap are on the `check_done` event's `detail_json`.
- **Claim rows are reused across re-checks** by `(content_id, claim_hash)`: state, legal key, pinned comment and user bindings carry over; rows no longer on the page are deleted.
- **"None" in Change evidence** is a user binding `evidence:none`. It resolves to an empty bundle, so the claim shows No evidence found, and survives re-checks.
- **Auto version bindings follow the work item.** Re-verify and re-check re-derive `jira_version` bindings (source `auto`) from the item's current fix versions. Without this a claim kept the version the item used to have (found by the "after move" test).
- **Performance subject** comes from the claim's own sentence when the model's subject is not in it (M1 note).
- **New setting `company_name`** (brief §8): the SOC 2 rewrite needs a name. Empty → taken from the claim's sentence → "Our company". Loading the sample sets it to "Acme Notes".
- **Page changed** = the page's current version differs from `checks.content_version`. Apply wording and Pin comment move the check to the page's new version when the page was unchanged before, so our own edits don't flag it.
- Dismissed and fixed claims leave the counts and sit under "Resolved"; Dismissed has Restore.

## Deferred (as agreed)

- M4: footer comments, tripwire triggers (`onIssueUpdated`, `onPageUpdated`, hourly, `reverifyWorker`), "Run tripwires now". `reverifyClaims` already does the verify-and-write part; M4 adds the side effects (events exist, comments don't).
- M5: Approve / Reject. The card and Library show approvals when rows exist.
- M7: Teamwork Graph page owners (`checks.owner_ids` currently holds the page's `ownerId`).

## Known limits

- UI Kit `Button` has no `aria-label`. Each card's action row is a `ButtonGroup` labelled "Actions for '{claim}'", and cards keep reading order equal to visual order (brief §11.7). Per-button labels like "Apply wording to '…'" exist in `panelCopy.actionLabel` but can't be attached to the buttons.
- Not verifiable without the site: UI Kit `Modal` inside the byline dialog, `rovo.open` from the byline, whether pinning an inline comment adds a page version, `dynamicProperties` refreshing after the dialog closes, `labels` on the legal project's create screen.
