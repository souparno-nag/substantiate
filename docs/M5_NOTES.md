# M5 notes (legal loop)

The legal loop is the "Waiting for legal" section of the ledger's Library tab. Decisions are in brief §24.

| Decision | Claim state | Library | Jira (as the reviewer) |
|---|---|---|---|
| Approve as written | `approved` | the claim's wording | comment, then Done if there is a way |
| Approve suggested wording | `approved_rewrite` | the suggested wording | comment, then Done if there is a way |
| Reject | `rejected` | nothing | comment with the note; stays open |

- The comment comes first. Whoever cannot comment on the work item changes nothing.
- The click carries the verdict and wording the reviewer saw; a claim that has changed since is refused.
- Approval never overrides evidence: an approved claim is still re-verified, and can be flagged again.
- A rejected claim cannot be sent to legal again (its work item key stays on it). Dismiss it, or change the wording
  on the page.
- "Approve as written" on a claim that isn't Supported gives a library row that says "Evidence changed" at once,
  because that status is derived from the claim's verdict.

## Found while building

- **Check again after Apply wording never read the new sentence** (since M2): the check follows our edit's page
  version, so the 24-hour cache re-verified the old claims. Now it re-reads when a claim on the page was applied.

## Site checks

Steps are in `docs/FINAL_TEST.md`. Not yet run.
