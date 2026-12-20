# M4 notes (tripwires)

## How it runs

| Source | What it re-checks | How fast |
|---|---|---|
| Jira issue: status, resolution, fix versions, due date | claims bound to the item and to the old and new versions | about 10 s plus queue time |
| Version released, unreleased, edited | claims bound to that version | same |
| Hourly job, and **Run tripwires now** (At risk tab) | claims bound to a version or to a dated register entry | within the hour, or at once |

All three put jobs on the `reverify` queue, which runs one at a time. A job re-verifies (asApp, no LLM), rewrites
pinned comments whose text changed, and posts at most one footer comment per page per 6 hours. Later changes wait
and are posted together (hourly job). A change undone before then is not mentioned.

## Decisions (also in brief §24)

- Version events added (not in the brief's first version of flow 2).
- The footer comment gives a generic reason and no Jira details. A pinned comment that was masked stays masked.
- A person's own Re-verify, Check again or register edit posts **no** footer comment; only tripwires do. So if
  someone re-checks a page before the hourly job notices a change, no comment follows for that change.
- Re-verifying some of a page's claims now takes the current release from all of the page's claims (a benchmark
  claim with only register evidence lost "the current release is …" when re-verified alone).
- Version reads throw on 429 and 5xx, so Forge retries the job, instead of treating the release as missing.

## Not covered

- Versions deleted, merged, archived or moved fire no subscribed event; the hourly job catches them for claims
  still bound to a version.
- A benchmark claim that isn't bound to the changed item or version picks up a new "current release" on the next
  hourly run.

## Site checks

To be filled in after the click-through.

**20 Dec, first click-through.** Run tripwires now worked (8 claims). The issue and release events arrived and ran,
but every one found 0 claims: the app was installed separately in Jira and Confluence, so it had two databases and
Jira events read the empty one. The fakes have one store, so no test could show it. The fix is **not decided**:
`app.compatibility` (brief §13.18) could not be confirmed as generally available, or as working for installation-link
installs (docs checked 20 Dec). At risk "Changed" also showed the last background re-check instead of the verdict
change; fixed in the code, not yet deployed.
