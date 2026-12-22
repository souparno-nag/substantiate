# Substantiate: Devpost submission (draft)

<!--
Before submitting:
- Replace [VIDEO URL] and every [timestamps] in the platform-use table.
- Brief §6 rule 9: run this text through Substantiate (Check claims on a page, or Claims Counsel) and only then say so.
  This draft does not claim it has been done.
- Category: Apps for Business Teams. Bonus prizes: Best app with Atlassian MCP (first), Best Agents, Best Teamwork Graph.
- The repository must be public before judges open the links.
-->

**When marketing gets ahead of engineering, Substantiate catches it.**

Substantiate checks the factual claims in marketing copy on Confluence pages against the evidence your company already
keeps in Jira and Confluence. A language model finds the claims; fixed, published rules decide the results.

Video: [VIDEO URL] · Code (MIT): https://github.com/souparno-nag/substantiate

> **Not legal advice.** Substantiate is an automated check against evidence on file. "Supported" means "matches the
> evidence on file", not "cleared". Legal makes the call.

## Inspiration

In 2025 NAD, the US advertising industry's self-regulatory body, recommended that Apple change or drop "Available Now"
claims for features that arrived in later updates, and found that footnotes didn't fix the main claim. The FTC has
expected advertisers to have a reasonable basis for objective claims before they publish them since 1984. Since
27 September 2026, EU rules ban generic green claims and offset-based "carbon neutral" product claims aimed at consumers,
and SOC 2 has always been an audit report, not a certification. The proof for most launch claims already sits in Jira and
Confluence, but checking copy against it is manual work, and AI writing tools make copy cheap while review time doesn't
scale.

## What it does

Open a Confluence page and click **Check claims**. Substantiate finds six kinds of factual claim:

- **availability:** "available now", "now live"
- **release timing:** "coming in February", "by Q1"
- **performance:** "2× faster", "tests show"
- **security standards:** "SOC 2 certified", "ISO 27001"
- **customer numbers and ratings:** "trusted by 500+ teams"
- **environmental:** "carbon neutral", "eco-friendly"

Each claim gets one of six results, always with the evidence and its date: **Supported**, **Needs qualifier**, **Stale
evidence**, **Contradicted by evidence**, **No evidence found** or **Restricted wording (EU)**. Where the evidence allows,
it suggests wording built only from numbers and dates on file. One click applies that wording to the page.

It rests on three ideas:

1. **The LLM finds claims; rules decide.** The model never gives a result. Deterministic rules compare each claim with Jira
   releases and work items, and with an evidence register of certificates, benchmarks, customer counts and notes. The
   rules are published in plain language.
2. **Evidence has tripwires.** Every claim keeps links to its evidence. When a release slips, ships or a certificate
   expires, the claims that rely on it are re-checked, the page's owners are mentioned in a footer comment, and pinned
   comments are updated.
3. **Legal only sees what's new or risky.** "Send to legal" creates a Jira work item carrying the claim and its evidence.
   Legal approves it as written, approves the suggested wording, or rejects it, and the decision is recorded as a comment
   on that work item. Approved wording goes into a library, still bound to its evidence: approval never overrides
   evidence, so an approved claim is flagged again if its evidence changes.

The same checks are available in **Rovo**, through the agent **Claims Counsel** and five tools that your own Rovo Studio
agents can use, and in **outside AI tools through MCP**, so a writing assistant can check a draft before anyone sees it.

## How we built it

Substantiate is a Forge app, using UI Kit throughout, with one installation shared by Confluence (required) and Jira
(optional).

| Module | Purpose |
|---|---|
| `confluence:contentBylineItem` | "Check claims" under each page title; the title shows the state; opens the claims panel |
| `confluence:globalPage` | The claims ledger: At risk, Library (with Waiting for legal), Evidence, Activity, Settings |
| `rovo:agent` | Claims Counsel |
| `rovo:skill` | `substantiation-rules`: which tool to call, how to read each result, and dated references for the rules |
| `action` ×6 | Check claims in text, Get page claims, Find evidence, List approved claims, Claims at risk, Send claim to legal |
| `rovo:mcp` | The five read-only actions as MCP tools |
| `llm` | Forge LLMs, Claude Haiku 5.5 |
| `sql` | Forge SQL: claims, evidence, bindings, library, events, settings |
| `trigger`, `scheduledTrigger`, `consumer` | Jira issue and release events, a five-minute sweep, and queues for checks and re-checks |

- **Finding claims:** the model is called with a forced tool schema (`report_claims`). Pattern detectors run as well, so
  obvious claims aren't silently dropped, and so a basic check still works when the model is unavailable or the daily
  limit is reached. Every claim must be an exact substring of the page.
- **Deciding:** one pure TypeScript function per kind of claim, with no network, clock or Forge imports, and `today` passed
  in. Golden tests pin the sample page's expected results; property tests (fast-check) check, for example, that a
  suggested number never exceeds the evidence.
- **Tripwires:** a `bindings` table indexed by evidence answers "which claims depend on this release?" in one query. Jira
  events and a five-minute sweep put re-checks on a queue that runs one job at a time, with no model call. Footer comments
  are limited to one per page in six hours, and later changes are saved up.
- **Permissions:** pages are read and edited as the user. Jira evidence is read as the app when a result is stored, so it
  doesn't depend on who clicked, and visibility is checked as the viewer every time a card is shown: evidence they can't
  see is masked. Rovo and MCP tools read everything as the user.
- **Teamwork Graph:** a page's owners come from the `confluencePageOwners` query, as the user. Errors, empty answers and
  slow answers mean "unknown", and the page's own owner is used instead.
- **No egress.** Nothing leaves Atlassian.

## Bonus prizes

### Best app with Atlassian MCP

- `rovo:mcp` exposes five read-only tools: `check-text-claims`, `get-page-claims`, `find-evidence`,
  `list-approved-claims` and `claims-at-risk`. The one that writes, `send-claim-to-legal`, is left out on purpose.
- After an admin turns the tools on (Atlassian Administration → Apps → Sites → your site → Connected apps → Substantiate →
  Tools), any MCP client can add `https://mcp.atlassian.com/forge/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c`. Tools run with
  that person's own permissions.
- Every tool returns compact JSON with the evidence and a not-legal-advice note.
- **Open-source skill for outside agents:**
  [`integrations/mcp-skill/SKILL.md`](https://github.com/souparno-nag/substantiate/blob/main/integrations/mcp-skill/SKILL.md)
  tells an AI writer to check marketing copy with Substantiate before finishing it, fix every claim that isn't Supported,
  and list what needs legal instead of presenting copy as approved.
- In the video: [timestamps].

### Best Agents

- **Claims Counsel** (`rovo:agent`) answers with the six actions and the `substantiation-rules` skill. It repeats results
  exactly as the tools return them, uses only the six result names, never tells anyone they can publish,
  and ends with "Not legal advice."
- The skill's references summarise, with dates and links, the FTC substantiation policy, NAD's "Available Now"
  decision, the EU's 2024/825 directive and SOC 2 wording.
- Conversation starters: "Check the claims on this page", "Can we say "available now" for Smart Export?", "Which approved
  claims can I use in the launch post?", "Which claims changed after the last release slip?"
- The panel's **Ask Claims Counsel** opens the agent about one claim.
- With `read:chat:rovo`, customers' own Studio agents can use the same tools.
- In the video: [timestamps].

### Best Teamwork Graph integration

- When someone checks a page, `confluencePageOwners` finds its owners, as that person. Those owners are mentioned in the
  tripwire's footer comment and listed in the ledger's At risk table.
- The Graph is only called while a person is waiting, because it is asUser-only. A failure never blocks a check.
- In the video: [timestamps].

## Challenges we ran into

- **Keeping the model out of the result.** The model's subjects and units weren't reliable enough to feed a rule ("2x
  faster" came back with the unit "x speed improvement"). Numbers, units, periods and standards are re-read by code, and
  the model's subject is used only where it appears in the claim's own sentence.
- **One database for two products.** Installed separately in Jira and Confluence, the app had two databases, and the
  Jira events read the empty one. Declaring Confluence required and Jira optional gives one installation, and the
  five-minute sweep makes tripwires independent of event delivery.
- **Teamwork Graph is user-only,** so it can't run in triggers or queues: owners are captured when someone checks the page.
- **Anchoring comments to exact text** in Confluence's document format, across bold text, mentions and macros. When
  Confluence can't anchor one, the card still works without it.
- **Calendar dates vs. instants:** a certificate's "valid until" must never shift with a time zone, while "approved at"
  must follow the viewer's.
- **Cost:** a daily cap on AI checks, a 24-hour cache per page version, a 3,000-character limit for tools, and a basic check
  when the model isn't available.

## Accomplishments that we're proud of

- The rules are deterministic, tested and published in plain language. Every result shows its evidence with a date.
- A tripwire that actually closes the loop: a slipped release changes the result on the page and tells the page's owner,
  with no one re-running anything.
- Approval that never overrides evidence.
- One engine behind the page panel, the ledger, the Rovo agent and the MCP tools, so a claim gets the same answer
  everywhere.
- People only see evidence they are allowed to see, in every surface.
- 654 automated tests, including golden tests for the sample launch and property-based tests of the rules.

## What we learned

- Where to draw the line between AI and rules: models are good at finding claims in prose; results that people act on
  need rules they can read.
- Forge's multi-app compatibility matters as soon as an app spans Jira and Confluence: storage follows the installation.
- Design for "unknown". An empty answer from Jira or the Graph is not evidence of anything, and "No evidence found" is
  not the same as untrue.
- Putting the evidence on the legal work item, and recording the decision as a comment there, keeps review in Jira
  instead of adding another queue.

## What's next

- Copy outside Confluence: website pages and Google Docs, through Teamwork Graph documents.
- Rule packs per region, beyond the EU and US.
- Deployments and goals from the Teamwork Graph as extra evidence.
- Claims in Jira Product Discovery ideas and in Jira Service Management replies to customers.
- An optional "make it read naturally" polish of suggested wording, with numbers and dates checked by code.

## Built with

forge, ui-kit, rovo, teamwork-graph, forge-sql, forge-llm, typescript, vitest, fast-check

## Evidence of platform use

| Feature | Where in the code | Video |
|---|---|---|
| Confluence byline item and global page (UI Kit) | `src/frontend/byline.tsx`, `src/frontend/ledger.tsx` | [timestamps] |
| Legal loop: Jira work item, decisions in the ledger | `src/resolvers/legalFlows.ts`, `src/frontend/components/ledger/LegalQueue.tsx` | [timestamps] |
| Rovo agent, skill and six actions | `manifest.yml`, `agent/prompt.txt`, `skills/`, `src/actions/` | [timestamps] |
| `rovo:mcp` (five tools) and the open-source skill | `manifest.yml`, `integrations/mcp-skill/SKILL.md` | [timestamps] |
| Teamwork Graph: page owners | `src/atlassian/twg.ts` | [timestamps] |
| Forge LLMs with a forced tool call | `src/atlassian/llm.ts`, `src/engine/extract.ts` | [timestamps] |
| Forge SQL with an index from evidence to claims | `src/data/bindings.ts` | [timestamps] |
| Jira events, scheduled trigger and queues | `src/jobs/` | [timestamps] |

## Testing instructions

Allow about 15 minutes. You need a site with Confluence, Jira and Rovo where you are an admin (the Codegeist demo site
works), and a **company-managed Jira software project** you administer.

Substantiate is an automated check against evidence on file. It is not legal advice.

### 1. Install

1. Open the [**installation link**](https://developer.atlassian.com/console/install/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c?signature=AYABeHaieCElxsCYWxbntnWLpy4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBA6hTAYU5coIP0SeZtBdmtgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE9by7QFoYYCUwFL2AIBEIA78AmzTKrT6SIrPOFASwI3YGIl2HRF7tHUb%2BpoVWLOJXDAhw%2FjSpaiBn%2F5TttzNbo%2BknyKm1EH6D%2BJYnAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF%2FzNh4l902j9EvVU%2FHSt%2BtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjgB3HJ5iwC4g9IO6AgEQgDv9YC7VnQpjzj9z9EojMxVWbIRGG0rcw1w4rLbikICsmYIxz56CkLuQkNQeETFC1eHMEcVPK3me8wP9ZwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZwyCrO%2FnTRVesS9GOKne20AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzY7qn%2FlzDIwuC%2FGH8CARCAO66LhDYNcbbBLkTr6XrRjI47t4zfrhYC9J6pNswoG4a7iOi7rGTawU9T%2BkoXZacst2j2xBguymil%2FLjVAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF6bnuQqd%2FrC6xsxOPWxsDD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLTLCo6cM%2FUzUpA0rVLzK0SaaXAsuKoZza%2Bfk3P3ib9a%2FxfJt3yAO29lt%2FrHZIEmQwxckoRWCewn299EfOfsBdy2%2B8%3D&product=confluence&product=jira).
2. Choose your site. The dialog says "This app will be installed on Confluence".
3. Under "Select any additional Atlassian apps that you would like to connect this app to", **tick Jira**.
4. Approve the permissions (what each one is for: see Permissions below). You see "Installation successful" for Confluence and
   for Jira.

If you skipped the Jira checkbox: [Atlassian Administration](https://admin.atlassian.com) → Apps → your site →
Substantiate, and connect Jira there.

**Why connect Jira:** the app has one installation and one database, and Confluence is its home. Connecting Jira to that
same installation lets the sample create releases and epics, lets the app read release evidence, and lets the Rovo agent
answer from inside Jira.

With Jira connected, a change to a release or work item re-checks the claims that depend on it within seconds. A sweep
every five minutes is the fallback, and **Run tripwires now** re-checks everything at once. The sample needs Jira, so
connect it before step 2.

### 2. Load the sample

Confluence → Apps → **Substantiate** → **Settings** → Load sample launch → choose the project and a space → **Load sample
launch**.

It creates a fictional product, "Acme Notes": three versions and two epics in Jira, an evidence page, a launch page and
four evidence entries. Only company-managed software projects are offered, because the sample needs versions and epics. If
none is listed: Jira → Projects → Create project → Software development → a company-managed Scrum or Kanban template.

**Remove sample** in the same place deletes what it created, and nothing else.

### 3. Check the launch page

1. Open **"Acme Notes launch copy (sample)"** and click **Check claims** under the title. Click the button in the panel and
   wait 10 to 20 seconds.
2. Expect seven claims: **3 not supported, 2 need attention, 2 supported**.

| Claim | Result |
|---|---|
| Smart Export is available now on all plans. | Contradicted by evidence: Acme 4.2 isn't released yet |
| Trusted by 500+ teams worldwide. | Contradicted by evidence: the register says 412 |
| Built on our carbon-neutral cloud. | Restricted wording (EU) |
| Exports run 2× faster than before. | Stale evidence: the benchmark is 14 months old |
| Acme Notes is SOC 2 certified. | Needs qualifier: SOC 2 is a report, not a certification |
| Smart Export is coming in {month}. | Supported |
| Audit Log is now live for every workspace. | Supported |

3. Try **Apply wording** on the "500+ teams" claim, **Pin comment** and **Change evidence**.

### 4. Trip a tripwire

1. In Jira, open the epic **Smart Export** and change **Fix versions** from Acme 4.2 to **Acme 4.3**.
2. Within seconds the launch page is re-checked: "Smart Export is coming in {month}" becomes **Contradicted by
   evidence**, and a footer comment mentions the page's owner and says it re-checked "because a linked Jira work item or
   release changed". If nothing has happened after a minute, the five-minute sweep catches it, or use Apps →
   Substantiate → **At risk** → **Run tripwires now**.

A page gets at most one such comment in six hours; later changes are saved up for the next one.

### 5. Send a claim to legal

1. On the "SOC 2 certified" card, click **Send to legal**. This creates a Jira work item carrying the evidence.
2. Substantiate → **Library** → **Waiting for legal** → **Approve suggested wording**.
3. The approved wording is in the library, your decision is a comment on the work item, and the card on the page now offers
   the approved version.

Approval never overrides evidence: if the evidence changes later, an approved claim is flagged again.

### 6. Ask Claims Counsel

1. Open Rovo chat and choose the agent **Claims Counsel**.
2. Send: `Check: Audit Log is now live for every workspace.` Expect **Supported**, with the Acme 4.1 release.
3. With the launch page open, try the starters, for example "Check the claims on this page".

In Rovo Studio, your own agents can use the same five read-only tools: create an agent → Tools → Substantiate.

### 7. Outside AI tools through MCP (optional)

Outside clients are off until an admin allows them.

1. Atlassian Administration → Apps → Sites → your site → **Connected apps** → Substantiate → **Tools** → turn on the tools.
2. In an MCP client, add the remote server `https://mcp.atlassian.com/forge/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c`, sign in
   and choose your site. In Claude Code:

   ```
   claude mcp add --transport http substantiate https://mcp.atlassian.com/forge/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c
   ```

3. Ask it to check a draft: "Check this post with Substantiate: Smart Export is available now, trusted by 500+ teams."

[`integrations/mcp-skill/SKILL.md`](https://github.com/souparno-nag/substantiate/blob/main/integrations/mcp-skill/SKILL.md) teaches an outside agent to do this before it
finishes any marketing copy.

### 8. Your own copy

Paste copy into any page and click Check claims. Add evidence in Substantiate → Evidence. Feature claims match Jira work
items by name.

### Good to know

- **Limits:** 200 AI checks per site per day. Atlassian also caps this app's total AI use per hour, across every site that
  has it installed. Past either limit a basic check runs, which finds claims by pattern only, and the panel says so.
- Pages are checked up to 20,000 characters, and text from Rovo or MCP up to 3,000.
- **Privacy:** nothing leaves Atlassian. Page text goes to the model Atlassian hosts only when someone clicks Check claims or
  calls the text check. Logs hold ids and counts, never page text.
- **Evidence you can't see** in Jira stays hidden from you in the panel, the agent and the tools.
- Settings and evidence can be changed by anyone who can open the app. Changes are listed under Activity.

### Permissions

| Permission | Used for |
|---|---|
| `read:page:confluence`, `read:space:confluence`, `read:confluence-content.summary` | Reading the page you check; listing spaces for the sample |
| `write:page:confluence` | Apply wording, only when someone clicks it; creating the sample pages |
| `delete:page:confluence` | **Remove sample** only: deletes the pages the loader created (they go to the trash) |
| `read:comment:confluence`, `write:comment:confluence` | Pinned comments and the tripwire's footer comment |
| `read:jira-work` | Release and work item evidence; release and work item events |
| `write:jira-work` | Sample epics; legal review items and their comments |
| `manage:jira-project` | Creating the three sample versions, and removing them |
| `read:jira-user` | Showing people's names |
| `read:chat:rovo` | Letting your own Rovo agents use the tools |
| `read:graph:page:confluence`, `read:graph:user:atlassian` | Finding a page's owners in the Teamwork Graph |

### If something goes wrong

| You see | Do this |
|---|---|
| "Creating versions needs the Administer project permission" | Choose a project you administer, or create Acme 4.1 (released), 4.2 and 4.3 by hand and load again; existing versions are reused |
| No projects in the list | Create a company-managed software project (step 2) |
| "Basic check" in the panel | An AI limit was reached. Results still work, but unusual wording may be missed |
| No footer comment after a minute | Wait for the five-minute sweep, or click Run tripwires now. If the page had a comment in the last six hours, the next one waits; the panel is up to date either way |

## Disclaimer

Substantiate is an automated check of marketing claims against evidence on file. It is **not legal advice** and does not
decide whether any claim is lawful. "Supported" means only that the claim matches the evidence on file. Legal review makes
the final call. "Acme Notes" and all sample data are fictional.
