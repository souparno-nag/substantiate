# M6 notes (Rovo and MCP)

| Action | What it reuses |
|---|---|
| `check-text-claims` | The page check's own find, bind and verify steps (`src/jobs/assess.ts`), with Jira read **as the user** |
| `get-page-claims` | The panel's data, with its visibility checks and masking |
| `find-evidence` | The engine's evidence lines; gives no verdict |
| `list-approved-claims` | The Library tab's rows, without retired wording |
| `claims-at-risk` | The At risk tab's claims, newest change first, with the previous result and the trigger |
| `send-claim-to-legal` | The panel's Send to legal. Not in MCP |

- Every answer is JSON in the §12.2 shape, at most 15,000 bytes. Extra items are dropped from the end and the note says so.
  The note always ends with the not-legal-advice line.
- A text check writes one `checks` row (kind `text`, tokens, no text), so it counts towards the daily cap. Its claims are
  numbered c1, c2, … and aren't stored, so they can't be sent to legal; the action explains that.
- The model gets 12 seconds of the 25 an action may take. After that a basic check runs. A call abandoned that way has no
  token count, so it doesn't count towards the cap.
- If Jira can't be read, the check still answers and says so.
- Text is cut at a space, and hard-wrapped lines are joined, so no number or claim is read in half.

## Consent

When someone hasn't given the app access yet, the platform reports it as an error and shows them a prompt. The panel and
ledger handlers were turning that error into "That did not work". It now passes through, in the actions as well. Found by
reading the SDK, not seen on the site: checking it needs a second account.

## Duplicate "Check claims in text" tool (seen 18 Dec)

- The manifest declares the action once and lists it once in `rovo:mcp`; a test now checks both.
- On 18 Dec the app had **two installations**, one in Confluence and one in Jira, and tools belong to an installation. Since
  20 Dec there is one (`7bf6afd2…`, checked with `forge install list` on 21 Dec).
- So two installations are the likely cause, and it should be gone. **Not confirmed:** that needs a look in Rovo Studio
  (`FINAL_TEST.md` 4.6).

## Platform change

Since 16 Dec Forge limits an app that isn't a paid Marketplace app to $1.00 of LLM use per hour, across all its
installations. Past that, calls fail and Substantiate runs basic checks. At the brief's estimate of about $0.0035 a check
that is roughly 280 checks an hour for all judges together.
