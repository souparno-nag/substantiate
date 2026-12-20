# M4 notes (tripwires)

## How it runs

| Source | What it re-checks | How fast |
|---|---|---|
| Jira issue: status, resolution, fix versions, due date | claims bound to the item and to the old and new versions | about 10 s plus queue time |
| Version released, unreleased, edited | claims bound to that version | same |
| Sweep every five minutes, and **Run tripwires now** (At risk tab) | every claim with evidence bound to it | within 5 minutes, or at once |

All of these put jobs on the `reverify` queue, which runs one at a time. A job re-verifies (asApp, no LLM), rewrites
pinned comments whose text changed, and posts at most one footer comment per page per 6 hours. Later changes wait
and are posted together (sweep). A change undone before then is not mentioned.

## Decisions (also in brief §24)

- Version events added (not in the brief's first version of flow 2).
- The footer comment gives a generic reason and no Jira details. A pinned comment that was masked stays masked.
- A person's own Re-verify, Check again or register edit posts **no** footer comment; only tripwires do. So if
  someone re-checks a page before the sweep notices a change, no comment follows for that change.
- Re-verifying some of a page's claims now takes the current release from all of the page's claims (a benchmark
  claim with only register evidence lost "the current release is …" when re-verified alone).
- Version reads throw on 429 and 5xx, so Forge retries the job, instead of treating the release as missing.

## Not covered

- Versions deleted, merged, archived or moved fire no subscribed event; the sweep catches them for claims
  still bound to a version.
- A benchmark claim that isn't bound to the changed item or version picks up a new "current release" on the next
  sweep.

## Site checks

To be filled in after the click-through.

**20 Dec, first click-through.** Run tripwires now worked (8 claims). The issue and release events arrived and ran,
but every one found 0 claims: the app was installed separately in Jira and Confluence, so it had two databases and
Jira events read the empty one. The fakes have one store, so no test could show it. Fix (developer's decision):
`app.compatibility` (brief §13.18), which needs the app removed from Jira and connected again, plus a five-minute
sweep that doesn't need the events. The docs give no release stage for multi-app compatibility and don't say how it
behaves through an installation link, or whether Jira can be read before it is connected: to be tested on a second
site. At risk "Changed" also showed the last background re-check instead of the verdict change; fixed.

**20 Dec, switch to one installation (dev site).** Uninstalled the Jira installation, deployed 4.13.0, connected
Jira with `forge install -p jira`. `forge install list` shows one installation id (`7bf6afd2…`) for Confluence
(required) and Jira. Still to check: the event tripwire (smoke test), the duplicate Rovo tool, and the same through
a production installation link.
