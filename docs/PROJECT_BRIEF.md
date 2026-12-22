# Substantiate: project brief

**Every marketing claim, checked against the evidence already in Jira and Confluence.** Codegeist 2026 (Atlassian), category **Apps for Business Teams**.

| | |
|---|---|
| Status | Build spec v1, written Sun 13 Dec 2026 (IST) |
| Deadline | **Wed 23 Dec 2026, 01:30 IST** (Devpost: Tue 22 Dec, 12:00 pm PT). Internal deadline: submit by **Tue 22 Dec, 21:00 IST** (re-planned 18 Dec; see §17) |
| Files | This file goes in the repo as `docs/PROJECT_BRIEF.md`. Agent steering: `CLAUDE.md` (Claude Code) and `.kiro/steering/substantiate.md` (Kiro), both from §15 |
| Rule | Verdicts come only from the rules in §9. If code and brief disagree, the brief wins. If the brief is wrong, fix the brief first and log it in §24 |

## 0. How to use this brief

- **You:** §1–5 (what and why), §11 (the UI and copy, which is your part), §17 (schedule), §18 (video, Devpost, judges), §22 (open questions).
- **Coding agent:** before writing code, read §6 (honesty), §7 (architecture), §8 (data), §9 (rules), §10 (engine), §13 (Forge rules) and §15 (conventions). Then build one milestone at a time with the prompts in §19. §20 is the sample data and the golden test table.
- Sections are numbered so prompts can say "implement §9.4".

## 1. Summary

Substantiate is a Forge app for marketing and legal teams. It reads marketing copy in Confluence (and any text sent to it from Rovo or an outside AI tool through MCP), finds the factual claims ("available now", "coming in February", "2× faster", "SOC 2", "trusted by 500+ teams", "carbon neutral") and checks each one against the company's own evidence: release status in Jira, benchmark and certificate records, customer counts.

It rests on three ideas:

1. **The LLM finds claims; fixed rules decide verdicts.** An LLM (Forge LLMs, Claude Haiku 5.5) extracts claims and suggests what they're about. Deterministic rules (§9) compare each claim with structured evidence and give one of six verdicts, always with the evidence and dates shown.
2. **Evidence has tripwires.** When a release slips or ships, a certificate expires or a benchmark ages out, every page using an affected claim is re-checked and its owner is told in Confluence.
3. **Legal only sees what's new or risky.** Approved claims go into a claims library, bound to their evidence. Only new or flagged claims go to legal, as Jira work items carrying the evidence. Approval never overrides evidence: if the evidence changes, the approved claim is flagged again.

Pitch line: *"When marketing gets ahead of engineering, Substantiate catches it."*

## 2. Hackathon context

### 2.1 Facts (checked 13 Dec 2026)

- Submissions close **Tue 22 Dec 2026, 12:00 pm PT = Wed 23 Dec, 01:30 IST**. Judging runs 5 Jan – 3 Feb 2027; winners around 15 Feb 2027. Rules: codegeist2026.devpost.com/rules.
- Build a Forge app that integrates with at least one of Jira, Confluence, JSM, Bitbucket, Teamwork Graph or Rovo, in one category. **Ours: Apps for Business Teams** ("help colleagues in marketing, sales, HR, finance, support, or legal move faster with the right information in front of them").
- Prizes per category: 1st $15k (+ two Team '27 AMER tickets, travel not included), 2nd $8k, 3rd $5k. Bonus tracks, six winners each at $1,500: Agents, MCP, Teamwork Graph, Marketplace. **One submission wins at most one grand prize and one bonus prize.**
- Stage 1 is pass/fail (fits the theme, reasonably uses the required APIs). Stage 2 scores five criteria at 20% each: Technological Implementation (works when tested, not a shallow wrapper or one hardcoded path), Design (a complete product), Potential Impact (a credible, specific case for a real audience), Innovation, Presentation (the video shows it working end to end).
- Submit: an installation link plus every setup step judges need; a public YouTube video under 5 minutes; category and bonus picks with bonus materials; how the project meets the technology requirement.
- Devpost tips (Dec 2026): use the free Rovo-enabled Codegeist site (`forge site provision`), not a normal Cloud trial; in the video show the real app in the Atlassian product, call out Forge usage and bonus features, and upload early.
- Judges test on the same kind of Rovo-enabled demo site; installation links work on any site.
- Forge LLM calls are billed to us, including judges' calls, with no free quota and no Codegeist credits (§10.7 caps the cost).

### 2.2 Bonus strategy

- **Primary: Best app with Atlassian MCP.** `rovo:mcp` exposes five read-only tools; the video shows Claude Desktop (or another MCP client) checking a draft post; an open-source `SKILL.md` for outside agents ships in the repo, as the bonus description invites.
- **Also eligible:** Best Agents (`rovo:agent` "Claims Counsel", `rovo:skill`, six `action`s, plus the `read:chat:rovo` scope so customers' own Studio agents can reuse the actions) and Best Teamwork Graph integration (three curated queries, §12.5).
- **Skip the Marketplace bonus.** An app submitted for Marketplace listing can't be shared by installation link, so we'd need a second copy of the app. Not worth it in five days.
- Devpost text leads with MCP and documents all three.

### 2.3 Submission checklist

- [ ] Production deploy; installation link from the developer console (Distribution → Sharing); installed and tested on a second site.
- [ ] `docs/JUDGES.md` and a Devpost "Testing" section with every step (§18.3), including the admin step that turns on MCP for outside clients.
- [ ] Public YouTube video under 5:00 (target 3:30), real product footage, Forge modules and bonus features named on screen.
- [ ] Devpost: category Business Teams; bonus MCP, Agents, Teamwork Graph; the "Evidence of platform use" table (§18.4).
- [ ] Public GitHub repo, MIT licence (not required, but it lets judges read the rules and the open-source MCP skill).
- [ ] `app.rovo` metadata present (required from 5 Jan 2027 for apps with `rovo:mcp` or `rovo:skill`, which is the first judging day).
- [ ] "Not legal advice" in the app, the README, Devpost and the video (§6).
- [ ] Daily LLM cap on (§10.7). No breaking deploys after submission; the app must keep working until judging ends on 3 Feb 2027.
- [ ] Keep the Devpost page unpublished until Tue 22 Dec (competitors can read public pages).

### 2.4 Competition (checked 5 and 13 Dec)

- Marketplace: no app checks marketing claims against engineering evidence. Nearby: about ten Confluence staleness or contradiction checkers (docs vs. docs, docs vs. Jira fields), approval-workflow apps, and Rovo's own Comms Crafter / Brand Voice Crafter agents, which check tone against brand guidelines, not facts against evidence.
- Outside Atlassian: IntelligenceBank's AI marketing compliance add-ins (for its own customers), Veeva PromoMats in pharma. Neither reads Jira.
- What sets us apart: evidence from the systems where the truth lives, tripwires when it changes, and an MCP tool for AI writers.

## 3. Problem and users

### 3.1 Why this matters

- **Availability claims are enforced.** In 2025 NAD (the US ad industry's self-regulatory watchdog) recommended that Apple modify or discontinue "Available Now" claims for Apple Intelligence features that rolled out later; an availability claim must be true when made, and any limitation belongs in the main claim, not a footnote. NAD has since said AI-related claims are a priority, and law firms tracking its 2026 cases list premature availability and unsupported performance claims as recurring problems.
- **Every objective claim needs proof before it runs.** The FTC's 1984 substantiation policy (still in force) requires a reasonable basis for ad claims before they are disseminated; claims like "tests show" need the level of proof they imply.
- **EU green claims changed on 27 Sep 2026.** Directive (EU) 2024/825 (EmpCo) bans, for consumer-facing practices, generic environmental claims without recognised excellent environmental performance, product claims of climate or carbon neutrality based on offsetting, and claims about a whole product when only part qualifies. Future claims ("net zero by 2030") need a detailed, public, verifiable plan checked by an independent expert.
- **Security wording matters.** SOC 2 is an attestation report by a CPA firm, not a certification; the AICPA asks companies not to say "SOC 2 certified".
- **The proof already exists, scattered.** Release status lives in Jira; benchmarks, certificates and customer counts live in Confluence pages and spreadsheets. Practitioner guides already suggest keeping a claims register in a Confluence space, so teams do this by hand today.
- **Review is the bottleneck.** AI writing tools make copy cheap; legal review time doesn't scale with it.

### 3.2 Users

- **Product marketing manager:** writes launch copy; needs a fast answer with evidence.
- **Content or social marketer:** drafts in AI tools; uses the MCP tool or Rovo.
- **Legal or compliance reviewer:** reviews only flagged claims and approves wording into the library.
- **Product or release manager:** owns Jira releases; sees which public claims depend on their dates.
- **Judges:** need the story in 30 seconds and the proof in three clicks.

## 4. Goals

### 4.1 MVP (must ship)

| ID | What | Acceptance |
|---|---|---|
| M1 | Claim engine | On the sample page (§20) it finds all 7 claims with the right types and anchors, and the verifiers produce the §20.4 verdicts; unit and property tests pass |
| M2 | Confluence page experience | Byline item shows the state; the panel shows claim cards with evidence; Re-verify, Apply wording, Pin comments, Change evidence, Send to legal, Dismiss and Ask Claims Counsel work |
| M3 | Claims ledger (global page) | Tabs At risk, Library, Evidence, Activity, Settings; evidence can be added and edited; "Load sample launch" builds the §20 data on any site |
| M4 | Tripwires | Changing Smart Export's fix version in Jira flips the timing claim and posts a footer comment mentioning the page owner within about a minute; hourly and "Run tripwires now" re-verify dates and expiries |
| M5 | Legal loop | "Send to legal" creates a Jira work item with the evidence; its Substantiate panel approves or rejects; approval adds to the library |
| M6 | Rovo and MCP | Claims Counsel answers using the actions and skill; the five tools appear for Rovo Studio agents and in an outside MCP client after the admin step |
| M7 | Teamwork Graph | During user-run checks: page owners (routing), deployments linked to bound work items (availability evidence), goals linked to bound work items (context); clean "not connected" states |
| M8 | Ship | Production deploy, installation link tested on a second site, `docs/JUDGES.md`, video, Devpost |

### 4.2 Next (only if MVP is done, in this order)

| ID | What |
|---|---|
| N1 | "Make it read naturally": an optional LLM polish of a template rewrite that must keep its numbers and dates (checked by code) |
| N2 | Check claims in Jira work item descriptions (campaign tasks) via `jira:issuePanel` |
| N3 | Space overview with UI Kit charts (verdicts by space, at-risk count over time) |
| N4 | Future environmental targets checked against an Atlassian goal and its updates (Teamwork Graph) |
| N5 | Auto re-check on publish for pages checked before (within the daily cap) |

## 5. Scope, non-goals and simplifications

**In scope:** the current version of Confluence pages; text sent from Rovo or MCP; Jira epics, work items and versions as evidence; the evidence register; Teamwork Graph enrichment; the legal loop.

**Not in scope:**
- legal advice or legal decisions (legal approves; we show evidence);
- crawling websites, images, PDFs, Google Docs or slides;
- non-English copy;
- price claims, and comparisons against named competitors beyond what a benchmark entry records;
- deciding whether vague praise is puffery (we flag objective claims only);
- changing a page without a person clicking a button.

**Simplifications we state openly (README "Limitations"):**
1. Six claim types (§9.1). Anything else is ignored.
2. A project's "current version" is its highest released Jira version.
3. Regions are a site-wide setting (default EU + US, EU consumer-facing).
4. The rules in §9 are simplified summaries of the sources in §25, written for flagging, not for legal conclusions.
5. Pages longer than 20,000 characters are checked up to that point, and the panel says so.
6. Settings and the evidence register have no admin restriction: anyone who can open the ledger can change them (§24, 19 Dec). Evidence edits and settings changes are logged in Activity.

## 6. Honesty rules (always apply; they override style)

1. **Not legal advice.** The panel footer, inline comments, Rovo answers, README, Devpost and video end card all say so. Legal makes the call.
2. **Verdict words are fixed:** Supported, Needs qualifier, Stale evidence, Contradicted by evidence, No evidence found, Restricted wording (EU). Never say "illegal", "unlawful", "false", "lie", "violation", "compliant" or "safe to publish". Tests enforce this (§16).
3. **The LLM never decides a verdict.** It finds claims and suggests subjects. Verdicts come from §9 rules over structured evidence.
4. **Supported means "matches the evidence on file"**, not "legally safe".
5. **Unknown is not fine.** No evidence gives "No evidence found", never Supported. An empty Teamwork Graph result means "unknown", never "no deployment".
6. **Every verdict shows its evidence**, each line with its source and an as-of date. Background re-checks say when they last ran.
7. **Rule sources are named and dated** in the skill references and `docs/RULES.md`, paraphrased, never copied.
8. **Sample data is fictional:** "Acme Notes" and its features. No real company names, logos or trademarks in the app, sample or video (text cards may name NAD/FTC/EU sources).
9. **Our own marketing passes our own rules.** No numbers about Substantiate (time saved, accuracy) unless we measured them. Before submitting, run the Devpost text through Substantiate and say so only if we did.
10. **Privacy:** page text goes to the Atlassian-hosted LLM only when someone clicks Check claims or calls an action; there is no external egress; logs contain ids and counts, never page text.

## 7. Architecture

### 7.1 Overview

```mermaid
flowchart LR
  subgraph CONF["Confluence"]
    BY["Byline item: Check claims<br/>(UI Kit panel)"]
    GP["Global page: Claims ledger"]
    CM["Inline + footer comments"]
  end
  subgraph JIRA["Jira"]
    REL["Epics, work items, versions"]
    LEG["Legal review work item<br/>+ issueContext panel"]
  end
  subgraph ROVO["Rovo"]
    AG["Agent: Claims Counsel<br/>+ skill substantiation-rules"]
    MCP["rovo:mcp: 5 tools"]
  end
  EXT["Outside MCP client<br/>(e.g. Claude Desktop)"] -->|mcp.atlassian.com/forge/appId| MCP
  BY --> RES["Resolvers (asUser)"]
  GP --> RES
  LEG --> RES
  AG --> ACT["Actions (asUser)"]
  MCP --> ACT
  RES -->|push| Q1["Queue check-page<br/>consumer, 300 s"]
  Q1 --> ENG["Engine: flatten → extract → bind → verify → rewrite"]
  ACT --> ENG
  ENG --> LLM["Forge LLMs<br/>claude-haiku-5-5"]
  ENG --> DB[("Forge SQL: claims, evidence,<br/>bindings, library, events")]
  ENG --> REL
  RES -->|asUser only| TWG["Teamwork Graph API<br/>owners, deployments, goals"]
  ACT -->|asUser only| TWG
  T1["Trigger: avi:jira:updated:issue"] --> TW["Tripwire re-verify (asApp)"]
  T2["Scheduled: hourly"] --> Q2["Queue reverify"] --> TW
  TW --> DB
  TW --> CM
```

### 7.2 Modules

| Module | Key | Purpose |
|---|---|---|
| `confluence:contentBylineItem` | `claims-byline` | "Check claims" in each page's byline; title shows the state; opens the claims panel |
| `confluence:globalPage` | `claims-ledger` | Apps → Substantiate: At risk, Library, Evidence, Activity, Settings, Load sample |
| `jira:issueContext` | `legal-review` | Panel on legal review work items (label `substantiate-review`): approve or reject |
| `rovo:agent` | `claims-counsel` | Claims Counsel |
| `rovo:skill` | `substantiation-rules` | How to use the actions and read verdicts, plus rule references |
| `rovo:mcp` | `substantiate-mcp` | Exposes five read-only actions as MCP tools |
| `action` ×6 | §12.2 | Shared by the agent, the skill and MCP |
| `llm` | `substantiate-llm` | Forge LLMs (model family `claude`) |
| `sql` | `main` | Forge SQL (`engine: mysql`) |
| `trigger` | `on-issue-updated`, `on-page-updated`, `on-lifecycle` | Jira issue updated; Confluence page updated; app installed/upgraded (migrations) |
| `scheduledTrigger` | `hourly` | Re-verify dates and expiries; run pending migrations |
| `consumer` | `check-page`, `reverify`, `migrate` | Long-running work (up to 300 s) |

### 7.3 Flows

1. **Check claims (user, Confluence).** Panel → `startCheck` resolver (asUser): reads the page ADF (the user must be able to see it), flattens it (§10.1, pure and fast), saves the flattened text with a new `checks` row, runs the Teamwork Graph page-owner query (asUser), pushes `{checkId}` to `check-page`, returns `checkId`. Consumer (asApp): flatten → extract (LLM, or basic mode) → bind (Jira asApp, register) → verify → rewrite → save claims and bindings → mark done. Panel polls `getCheck` every 1.5 s (max 90 s), then calls `enrichGraph` (asUser: deployments and goals for bound work items) and `getPageClaims`, which **re-checks visibility of every linked Jira item as the user** (bulk fetch) and hides details the user can't see ("Evidence in a project you can't view").
2. **Tripwire (Jira event).** `avi:jira:updated:issue` → if status, resolution, fix versions or due date changed (and the item isn't a `substantiate-review` item), or a version is released, unreleased or edited (`avi:jira:released:version`, `avi:jira:unreleased:version`, `avi:jira:updated:version`) → queued on `reverify`, one job at a time → find claims bound to that work item or to the old/new versions → re-verify (asApp, no LLM) → for each changed verdict: update the claim, log an event, update the pinned inline comment, and post one footer comment per page mentioning its owner (at most one per page per 6 hours; batch the rest).
3. **Scheduled.** Every five minutes: push batches of up to 300 claims that have evidence bound to them to `reverify`; same handling as the tripwire, no LLM. Hourly: run pending migrations.
4. **Rovo action / MCP tool.** Runs synchronously in the user's context (25 s limit): text ≤ 3,000 characters, one LLM call, Jira asUser, register, optional Teamwork Graph. Returns JSON text (§12.2).
5. **Send to legal → approve.** Resolver (asUser) creates the Jira work item; the `legal-review` panel approves (library entry, claim state, optional transition to Done, Jira comment) or rejects.
6. **Confluence page updated.** If not `selfGenerated` and the page has a check → mark it "changed since last check" (no automatic LLM call in the MVP).

### 7.4 Who calls what as whom

| Context | Confluence/Jira REST | Teamwork Graph | LLM |
|---|---|---|---|
| UI resolvers | asUser: page reads and edits, Jira pickers (Change evidence search), Jira creates, visibility checks when showing a card. asApp: Jira evidence reads when verifying or re-verifying (so the stored verdict doesn't depend on who clicked), app-authored comments | asUser | no (pushes to queue) |
| Queue consumers, triggers, hourly | asApp | **never** (asUser only) | yes (check-page only) |
| Actions / MCP tools | asUser | asUser | yes |

### 7.5 Manifest (`manifest.yml`, target state)

Keep the `app.id` and runtime that `forge create` generates. Check every key with `forge lint` before deploying.

```yaml
modules:
  confluence:contentBylineItem:
    - key: claims-byline
      title: Check claims
      tooltip: Check this page's claims against your evidence (not legal advice)
      icon: resource:icons;substantiate.svg
      resource: byline-ui
      render: native
      resolver:
        function: ui-resolver
      dynamicProperties:
        function: byline-props
      viewportSize: large
  confluence:globalPage:
    - key: claims-ledger
      title: Substantiate
      route: claims-ledger
      icon: resource:icons;substantiate.svg
      resource: ledger-ui
      render: native
      resolver:
        function: ui-resolver
  jira:issueContext:
    - key: legal-review
      title: Claim review
      label: Substantiate
      resource: legal-ui
      render: native
      resolver:
        function: ui-resolver
      displayConditions:
        jiraExpression: 'issue.labels.includes("substantiate-review")'
  rovo:agent:
    - key: claims-counsel
      name: Claims Counsel
      description: Checks marketing claims against your Jira and Confluence evidence. Not legal advice.
      icon: resource:icons;claims-counsel.svg
      prompt: resource:agent;prompt.txt
      conversationStarters:
        - Check the claims on this page
        - Can we say "available now" for Smart Export?
        - Which approved claims can I use in the launch post?
        - Which claims changed after the last release slip?
      actions:
        - check-text-claims
        - get-page-claims
        - find-evidence
        - list-approved-claims
        - claims-at-risk
        - send-claim-to-legal
      skills:
        - substantiation-rules
  rovo:skill:
    - key: substantiation-rules
      source:
        dir: skills/substantiation-rules
      dependencies:
        tools:
          - check-text-claims
          - get-page-claims
          - find-evidence
          - list-approved-claims
          - claims-at-risk
  rovo:mcp:
    - key: substantiate-mcp
      name: Substantiate
      tools:
        - check-text-claims
        - get-page-claims
        - find-evidence
        - list-approved-claims
        - claims-at-risk
  action:
    - key: check-text-claims
      name: Check claims in text
      function: act-check-text
      actionVerb: GET
      description: |
        Checks factual marketing claims in a piece of text (availability, release timing, performance,
        security or compliance standards, customer numbers or ratings, environmental claims) against the
        company's evidence in Jira, Confluence and the Substantiate evidence register. Returns one verdict
        per claim with evidence and suggested wording. Use before publishing or approving copy.
      inputs:
        text:
          title: Text
          type: string
          required: true
          description: The marketing copy to check, up to 3,000 characters.
        regions:
          title: Regions
          type: string
          required: false
          description: Comma-separated markets the copy is for, for example "EU,US". Defaults to the site setting.
    - key: get-page-claims
      name: Get page claims
      function: act-get-page-claims
      actionVerb: GET
      description: |
        Returns the latest claim check for a Confluence page: each claim, its verdict, evidence and
        suggested wording. Uses the current page if no page id is given.
      inputs:
        pageId:
          title: Page id
          type: string
          required: false
          description: Confluence page id. Leave empty to use the page the user is viewing.
    - key: find-evidence
      name: Find evidence
      function: act-find-evidence
      actionVerb: GET
      description: |
        Finds evidence that could support a claim: evidence register entries (certificates, counts,
        benchmarks) and Jira epics, work items and release versions matching a subject.
      inputs:
        query:
          title: Subject
          type: string
          required: true
          description: A feature, product, standard or metric, for example "Smart Export" or "SOC 2".
    - key: list-approved-claims
      name: List approved claims
      function: act-list-approved
      actionVerb: GET
      description: |
        Lists claims legal has approved, with whether their evidence still supports them.
      inputs:
        topic:
          title: Topic
          type: string
          required: false
          description: Optional subject to filter by, for example "security".
    - key: claims-at-risk
      name: Claims at risk
      function: act-claims-at-risk
      actionVerb: GET
      description: |
        Lists claims on Confluence pages that are not supported or need attention, most recently changed first.
      inputs:
        limit:
          title: Limit
          type: integer
          required: false
          description: Maximum number of claims to return (default 20).
    - key: send-claim-to-legal
      name: Send claim to legal
      function: act-send-to-legal
      actionVerb: CREATE
      description: |
        Creates a legal review work item in Jira for one checked claim, with its evidence attached.
      inputs:
        claimId:
          title: Claim id
          type: string
          required: true
          description: The id of a claim returned by get-page-claims or claims-at-risk.
        note:
          title: Note
          type: string
          required: false
          description: Optional note for the reviewer.
  llm:
    - key: substantiate-llm
      model:
        - claude
  sql:
    - key: main
      engine: mysql
  trigger:
    - key: on-issue-updated
      function: on-issue-updated
      events:
        - avi:jira:updated:issue
        - avi:jira:released:version
        - avi:jira:unreleased:version
        - avi:jira:updated:version
      filter:
        ignoreSelf: true
    - key: on-page-updated
      function: on-page-updated
      events:
        - avi:confluence:updated:page
    - key: on-lifecycle
      function: on-lifecycle
      events:
        - avi:forge:installed:app
        - avi:forge:upgraded:app
  scheduledTrigger:
    - key: hourly
      function: hourly
      interval: hour
    - key: tripwire-sweep
      function: tripwire-sweep
      interval: fiveMinute
  consumer:
    - key: check-page-consumer
      queue: check-page
      function: check-worker
    - key: reverify-consumer
      queue: reverify
      function: reverify-worker
    - key: migrate-consumer
      queue: migrate
      function: migrate-worker
  function:
    - key: ui-resolver
      handler: index.uiResolver
    - key: byline-props
      handler: index.bylineProps
    - key: act-check-text
      handler: index.actCheckText
    - key: act-get-page-claims
      handler: index.actGetPageClaims
    - key: act-find-evidence
      handler: index.actFindEvidence
    - key: act-list-approved
      handler: index.actListApproved
    - key: act-claims-at-risk
      handler: index.actClaimsAtRisk
    - key: act-send-to-legal
      handler: index.actSendToLegal
    - key: on-issue-updated
      handler: index.onIssueUpdated
    - key: on-page-updated
      handler: index.onPageUpdated
    - key: on-lifecycle
      handler: index.onLifecycle
    - key: hourly
      handler: index.hourly
    - key: check-worker
      handler: index.checkWorker
      timeoutSeconds: 300
    - key: reverify-worker
      handler: index.reverifyWorker
      timeoutSeconds: 300
    - key: migrate-worker
      handler: index.migrateWorker
      timeoutSeconds: 300
resources:
  - key: byline-ui
    path: src/frontend/byline.tsx
  - key: ledger-ui
    path: src/frontend/ledger.tsx
  - key: legal-ui
    path: src/frontend/legal.tsx
  - key: icons
    path: assets/icons
  - key: agent
    path: agent
app:
  id: ari:cloud:ecosystem::app/<from forge create>
  runtime:
    name: nodejs24.x   # keep whatever forge create generates
  compatibility:       # one installation and database across both apps (§13.18)
    confluence:
      required: true
    jira:
      required: false
  rovo:
    tag: subst
    description: Checks marketing claims against Jira and Confluence evidence
    keywords:
      - claims
      - marketing
      - compliance
permissions:
  scopes:
    - read:page:confluence
    - write:page:confluence
    - read:comment:confluence
    - write:comment:confluence
    - read:space:confluence
    - read:confluence-content.summary
    - read:jira-work
    - write:jira-work
    - manage:jira-project        # sample loader creates versions; say so in JUDGES.md
    - read:jira-user
    - read:chat:rovo             # customers' own Rovo agents can use our actions
    - read:graph:page:confluence
    - read:graph:user:atlassian
    - read:graph:issue:jira
    - read:graph:deployment:external
    - read:graph:goal:atlassian
```

Notes: no `permissions.external` (no egress). If the consumer syntax differs in your `@forge/events` version, follow `forge lint`. The `jiraExpression` display condition has known quirks; if the panel doesn't appear, drop the condition and render a "Not a Substantiate review" empty state instead.

## 8. Data model (Forge SQL)

One statement per call, parameters with `?` via `sql.prepare(...).bindParams(...).execute()`, no foreign keys, idempotent DDL. Migrations run through `migrationRunner` in the `migrate` consumer (pushed on install/upgrade, and by the hourly job as a fallback). Timestamps are UTC.

```sql
-- v001
CREATE TABLE IF NOT EXISTS evidence (
  id VARCHAR(36) PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,            -- certificate | metric | benchmark | note
  claim_type VARCHAR(16) NOT NULL,      -- availability | timing | performance | security | social_proof | environmental
  title VARCHAR(255) NOT NULL,          -- "SOC 2 Type II report", "Active customer teams", "Export speed benchmark"
  subject VARCHAR(255) NULL,            -- feature, product, standard or metric it is about
  standard VARCHAR(40) NULL,            -- for certificates: "SOC 2", "ISO 27001"
  value_num DOUBLE NULL,                -- 412, 2.1, 4.6
  value_unit VARCHAR(40) NULL,          -- "teams", "x", "rating"
  value_text TEXT NULL,                 -- scope notes, baseline ("vs v3.6"), specific fact text
  version_tested VARCHAR(40) NULL,      -- "3.8"
  as_of DATE NULL,                      -- when measured
  valid_until DATE NULL,                -- report or certificate expiry
  flags VARCHAR(255) NULL,              -- comma list: recognised_excellence, not_offset_based, independent_verification, plan
  source_url VARCHAR(1024) NULL,
  confluence_page_id VARCHAR(40) NULL,
  owner_account_id VARCHAR(128) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
);
-- v002
CREATE TABLE IF NOT EXISTS checks (
  id VARCHAR(36) PRIMARY KEY,
  content_id VARCHAR(40) NOT NULL,      -- Confluence page id, or "text" for actions
  content_kind VARCHAR(8) NOT NULL,     -- page | text
  content_version INT NULL,
  flat_json LONGTEXT NULL,              -- flattened text + spans (§10.1), deleted when the check finishes; keep under 900 KB (1 MiB request limit)
  status VARCHAR(12) NOT NULL,          -- queued | running | done | failed
  mode VARCHAR(8) NULL,                 -- ai | basic
  error TEXT NULL,
  requested_by VARCHAR(128) NULL,
  owner_ids VARCHAR(512) NULL,          -- page owners from Teamwork Graph or the page's ownerId
  model VARCHAR(40) NULL,
  tokens_in INT NULL,
  tokens_out INT NULL,
  started_at DATETIME NOT NULL,
  finished_at DATETIME NULL,
  INDEX idx_checks_content (content_id, started_at)
);
-- v003
CREATE TABLE IF NOT EXISTS claims (
  id VARCHAR(36) PRIMARY KEY,
  content_id VARCHAR(40) NOT NULL,
  content_version INT NULL,
  check_id VARCHAR(36) NOT NULL,
  claim_hash VARCHAR(64) NOT NULL,      -- sha256(normalised claim_text + type): keeps state across re-checks
  sentence TEXT NOT NULL,
  claim_text VARCHAR(500) NOT NULL,     -- exact substring of the page text
  anchor_text VARCHAR(500) NULL,        -- part of claim_text inside one text node (§10.1)
  match_index INT NULL,
  match_count INT NULL,
  claim_type VARCHAR(16) NOT NULL,
  subject VARCHAR(255) NULL,
  facts_json TEXT NULL,                 -- numbers, period, standard, env_kind, universal_scope, establishment
  verdict VARCHAR(16) NOT NULL,         -- supported | needs_qualifier | stale | contradicted | no_evidence | restricted
  reason TEXT NOT NULL,
  evidence_json TEXT NULL,              -- evidence lines shown on the card
  rewrite VARCHAR(500) NULL,
  library_id VARCHAR(36) NULL,
  inline_comment_id VARCHAR(40) NULL,   -- "failed" if anchoring failed
  state VARCHAR(16) NOT NULL,           -- open | fixed | dismissed | with_legal | approved | approved_rewrite | rejected
  legal_issue_key VARCHAR(40) NULL,
  checked_at DATETIME NOT NULL,
  verdict_changed_at DATETIME NULL,
  INDEX idx_claims_content (content_id),
  INDEX idx_claims_hash (content_id, claim_hash),
  INDEX idx_claims_legal (legal_issue_key)
);
-- v004
CREATE TABLE IF NOT EXISTS bindings (
  claim_id VARCHAR(36) NOT NULL,
  ref_kind VARCHAR(16) NOT NULL,        -- jira_issue | jira_version | evidence | library
  ref_id VARCHAR(64) NOT NULL,          -- issue id, version id, evidence id, library id
  source VARCHAR(8) NOT NULL,           -- auto | user | library
  PRIMARY KEY (claim_id, ref_kind, ref_id),
  INDEX idx_bindings_ref (ref_kind, ref_id)
);
-- v005
CREATE TABLE IF NOT EXISTS library (
  id VARCHAR(36) PRIMARY KEY,
  canonical_text VARCHAR(500) NOT NULL,
  claim_type VARCHAR(16) NOT NULL,
  subject VARCHAR(255) NULL,
  bindings_json TEXT NOT NULL,          -- [{ "ref_kind": "...", "ref_id": "..." }]
  status VARCHAR(12) NOT NULL,          -- approved | retired
  approved_by VARCHAR(128) NULL,
  approved_at DATETIME NULL,
  legal_issue_key VARCHAR(40) NULL,
  notes TEXT NULL
);
-- v006
CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(36) PRIMARY KEY,
  at DATETIME NOT NULL,
  kind VARCHAR(32) NOT NULL,            -- check_done | verdict_changed | evidence_changed | sent_to_legal | approved | rejected | retired | rewrite_applied | comment_posted | settings_changed
  claim_id VARCHAR(36) NULL,
  content_id VARCHAR(40) NULL,
  detail_json TEXT NULL,
  actor VARCHAR(128) NULL,              -- account id, or "app"
  INDEX idx_events_at (at)
);
-- v007
CREATE TABLE IF NOT EXISTS settings (
  k VARCHAR(64) PRIMARY KEY,
  v TEXT NOT NULL
);
```

**Settings (defaults):**

| Key | Default | Meaning |
|---|---|---|
| `regions` | `EU,US` | Rule packs to apply |
| `eu_consumer_facing` | `true` | EmpCo amends the EU consumer-practices directive; if copy is B2B-only, EU green rules downgrade from Restricted to Needs qualifier |
| `benchmark_max_age_months` | `12` | Older benchmarks are Stale |
| `metric_max_age_days` | `90` | Older counts and ratings are Stale |
| `cert_warning_days` | `30` | Supported, with an "expires in N days" note |
| `evidence_projects` | empty (all visible) | Jira project keys searched for evidence |
| `legal_project_key` | set by sample loader or Settings | Where legal review items go |
| `daily_check_cap` | `200` | AI checks per site per day; then basic mode |
| `max_page_chars` / `max_text_chars` | `20000` / `3000` | Truncation limits |
| `llm_model` | `claude-haiku-5-5` | Extraction model |
| `sample_ids` | empty | Ids created by the sample loader |
| `company_name` | empty | Used in suggested wording ("{Company} has a SOC 2 report"); if empty, taken from the claim's sentence, else "Our company" |

## 9. Claim rules (the single source of truth)

### 9.1 Claim types and detectors

The LLM extracts claims (§10.2). Regex detectors run too, so basic mode works without the LLM and the LLM can't silently drop obvious claims. All patterns are case-insensitive.

| Type | Detector (candidates) | Notes |
|---|---|---|
| `availability` | `available now`, `now available`, `now live`, `is (now )?live`, `out now`, `launch(ed\|es) today`, `generally available`, `now in GA`, `you can now`, `is here` | Subject = the feature named before the phrase |
| `timing` | (`coming`\|`launching`\|`arriving`\|`available`\|`ships`\|`shipping`\|`rolling out`) within 40 characters before (`in`\|`by`\|`this`\|`next`\|`from`\|`on`) + month name, `Q1`–`Q4` (optional year), `H1`/`H2`, a year, a full date, `next month`, `next quarter` | "Coming soon" is not checkable; ignore it |
| `performance` | number + (`x`\|`×`\|`times`) + comparative (`faster`, `quicker`, `more`, `less`, `fewer`, `better`, `smaller`, `cheaper`); number + `%` + comparative; superlatives `fastest`, `quickest`, `#1`, `number one`, `most accurate`, `lowest latency`; establishment phrases (`tests`\|`studies`\|`benchmarks`\|`data`) + (`show`\|`prove`\|`confirm`) | |
| `security` | `SOC 2` (optionally `Type I/II`), `ISO 27001`, `ISO 27701`, `HIPAA`, `GDPR`, `PCI DSS`, `FedRAMP`, `HITRUST`, `CSA STAR`, `Cyber Essentials`, near `certified`, `certification`, `compliant`, `audited`, `accredited`, `attested`, `report` | |
| `social_proof` | (`trusted by`\|`used by`\|`loved by`\|`chosen by`\|`join`\|`over`\|`more than`) + number (`k`/`m`, `+`) + (`teams`\|`customers`\|`companies`\|`businesses`\|`organizations`\|`organisations`\|`users`\|`developers`\|`brands`); ratings `4.8/5`, `4.8 out of 5`, `4.8 stars` | |
| `environmental` | generic: `eco-friendly`, `environmentally friendly`, `green`, `sustainable`, `responsible`, `planet-friendly`, `climate-friendly`, `earth-friendly`, `ecological`, `eco`, `natural`, `biodegradable`, `energy-efficient`, `good for the planet`; neutrality: `carbon neutral`, `climate neutral`, `CO2 neutral`, `net zero`, `carbon negative`, `climate positive`, `carbon free`, `zero emissions`; future: `by 20xx` near an environmental term | `green`, `natural` and `responsible` are often not environmental: keep a detector hit only if the LLM also classifies it `environmental` with confidence ≥ 0.6 (in basic mode, only neutrality terms count) |

### 9.2 Verdicts

| Verdict | Label | Group | Lozenge | Icon | Plain meaning |
|---|---|---|---|---|---|
| `supported` | Supported | ok | success | check | Matches the evidence on file |
| `needs_qualifier` | Needs qualifier | attention | moved | warning | True only with a qualifier or a wording change |
| `stale` | Stale evidence | attention | moved | clock | Evidence exists but is too old or out of date |
| `contradicted` | Contradicted by evidence | not_supported | removed | cross | The evidence on file says otherwise |
| `no_evidence` | No evidence found | not_supported | removed | question | Nothing on file supports this yet |
| `restricted` | Restricted wording (EU) | not_supported | removed | block | This wording isn't allowed for EU consumers without specific proof |

Never show colour alone: every lozenge has its icon and label.

### 9.3 Evidence and freshness

- **Jira:** work items (status category, resolution date, fix versions) and versions (released flag, release date). The "current version" of a project is its highest released version (natural sort of names; skip names that don't parse).
- **Register** (`evidence` table): certificates (`valid_until`), metrics (`value_num`, `value_unit`, `as_of`), benchmarks (`value_num`, `version_tested`, `as_of`, baseline in `value_text`, method link in `source_url`), notes (scope limits, specific environmental facts).
- **Teamwork Graph** (user-run checks only): production deployments linked to a bound work item; goals linked to it; page owners. These add evidence lines; they never turn an unsupported claim into Supported on their own.
- **Library:** an approved claim keeps its bindings. Its verdict still comes from the evidence; the card adds "Approved by … on …".
- Dates compare in UTC; "today" is injected into the engine, never read inside it.

### 9.4 Rules per type

`v` = the bound version (if the bound work item has several fix versions: the released one if any, otherwise the earliest by release date). Messages are templates for `src/copy/` (§11.8).

**Availability**
1. Nothing bound → `no_evidence`: "No Jira work item or release found for {subject}. Link one in Change evidence."
2. `v` exists and is released → `supported`: "Release {v} shipped on {date}." If the claim has universal scope ("all plans", "every workspace", "everyone") and a register note for this subject limits scope → `needs_qualifier`: "Available on {scope} only, per {evidence}."
3. `v` exists and isn't released → `contradicted`: "Release {v} isn't released yet{; it's planned for {date}}." Rewrite: "{Subject} is coming in {Month YYYY}" (or "is coming soon" without a date).
4. No version, work item done → `supported`: "{key} is Done (resolved {date}). No release version is linked."
5. No version, work item not done → `contradicted`: "{key} is {status}."
6. Teamwork Graph: a successful production deployment adds "Deployed to production on {date}". It changes no verdict.

**Timing** ("coming in February", "by Q1"). Apply in this order; the first match wins. `D` = release date of `v`, `[S, E]` = the claimed period, `T` = today.
1. No period resolved → `no_evidence`: "Couldn't read a date or period."
2. No bound version with a release date → `no_evidence`: "No release with a date found for {subject}."
3. `v` released → `stale`: "Already released on {date}; say it's available now." Rewrite: "{Subject} is available now."
4. `E` < `T` (the period has ended, not released) → `contradicted`: "The promised period ({period}) has passed."
5. `D` > `E` → `contradicted`: "Release {v} is planned for {date}, after {period}." Rewrite: "{Subject} is coming in {Month YYYY}."
6. `D` < `T` → `stale`: "Release {v} was due {date} and isn't released."
7. Otherwise (`T` ≤ `D` ≤ `E`; shipping before the period starts also counts) → `supported`: "Release {v} is planned for {date}, within {period}."

Periods: month names mean the next occurrence of that month (this month if it hasn't ended); `Q1`–`Q4` and `H1`/`H2` likewise unless a year is given; a year alone means that calendar year; full dates are inclusive. The LLM returns ISO periods; the code re-derives them for month, quarter and year phrases and the code's value wins.

**Performance**
1. No benchmark bound → `no_evidence`: "No benchmark on file for {subject}. Objective performance claims need test data."
2. Superlative ("fastest", "#1") → `needs_qualifier`: "Objective superlatives need comparative test data against named alternatives; legal decides whether vague praise is puffery."
3. Claimed value > measured value → `contradicted`: "The benchmark measured {measured}{unit}; the copy says {claimed}{unit}." (This takes priority; add the staleness note if 4 or 5 also apply.)
4. Benchmark older than `benchmark_max_age_months` → `stale`: "The benchmark is {n} months old (your limit is {max})."
5. Major version of `version_tested` < major version of the current version → `stale`: "The benchmark ran on v{x}; the current release is {current}."
6. Establishment claim ("tests show") and no method link → `needs_qualifier`: "'Tests show' needs the test method on file."
7. Otherwise → `supported`: "Benchmark on v{x} ({Mon YYYY}) measured {measured}{unit}."
Rewrite for 3–5: "In our {Month YYYY} benchmark on v{x}, {subject} ran {measured}× faster{ than baseline}."

**Security and compliance**
1. No certificate or report for the standard → `no_evidence`: "No {standard} report or certificate on file."
2. Latest `valid_until` before today → `stale`: "{title} expired on {date}."
3. Standard is SOC 2 and the text says "certified" or "certification" → `needs_qualifier`: "SOC 2 is an audit report (attestation), not a certification. Your {title} is valid until {date}." Rewrite: "{Company} has a SOC 2 {Type} report from an independent auditor."
4. Otherwise → `supported`: "{title} is valid until {date}." Within `cert_warning_days` of expiry, add "Expires in {n} days."

**Social proof**
1. No matching metric → `no_evidence`: "No {unit} count on file." A metric matches only within the same unit family: teams (teams, workspaces); organisations (customers, companies, businesses, organizations, organisations, brands); people (users, developers, people, members); rating. A claim about users is never compared with a count of teams.
2. Claimed > measured → `contradicted`: "Your register says {value} {unit} as of {date}." Rewrite: the claim text with the claimed number replaced by `niceFloor(value)` (keep the "+" and the rest of the sentence); ratings: "Rated {value} out of 5 ({source}, {Month YYYY})".
3. Metric older than `metric_max_age_days` → `stale`: "This count is {n} days old (your limit is {max})."
4. Otherwise → `supported`: "Your register says {value} {unit} as of {date}."
`niceFloor(v)`: below 10 → `v` itself (no "+"); below 100 → round down to 10; below 1,000 → to 50; below 10,000 → to 500; otherwise to 1,000.

**Environmental** (EU rules apply when `regions` includes EU)
1. Neutrality term ("carbon neutral", "net zero" about a product or service):
   - EU and consumer-facing, and no evidence flagged `not_offset_based` → `restricted`: "Since 27 Sep 2026, EU rules ban product claims of carbon or climate neutrality based on offsetting. Nothing on file shows this one isn't."
   - Evidence flagged `not_offset_based` → `needs_qualifier`: "Say exactly what is neutral, how, and since when, and keep the evidence linked."
2. Generic term ("eco-friendly", "green", "sustainable"):
   - EU and consumer-facing: `restricted` ("Generic green wording needs recognised excellent environmental performance in the EU since 27 Sep 2026."), unless evidence is flagged `recognised_excellence` and the word isn't "sustainable" or "responsible" → `needs_qualifier`: "Replace the generic word with the specific certified attribute ({title})."
   - Otherwise (US only, or B2B): `needs_qualifier`: "Broad environmental claims are hard to substantiate; name a specific, measurable benefit."
3. Future target ("net zero by 2030") → `no_evidence` unless evidence flagged `plan` and `independent_verification` exists → `supported` ("Plan and independent verification on file: {title}"); only `plan` → `needs_qualifier` ("Future claims need an independent expert's verification of the plan.").
4. Suggestion (not an automatic rewrite): if the register holds a specific environmental fact (kind `note` or `metric`, type environmental), show "Consider a specific, verified fact instead: '{value_text}'."

### 9.5 Rewrites

- Rewrites are deterministic templates from §9.4. They may only use numbers, dates and names from the evidence bundle. Tests check that a rewrite's numbers never exceed the evidence (§16).
- No rewrite for `restricted` (suggestion only) or `no_evidence` (add evidence or send to legal).
- "Apply wording" is offered only when `claim_text` lies inside one text node (§10.6).

### 9.6 What the LLM may and may not do

- **May:** find claims, copy their exact text, classify type, name the subject, read numbers, resolve periods to ISO dates, flag universal scope, establishment wording, standards and environmental kind, and give a confidence.
- **May not:** decide verdicts, write evidence, invent subjects not in the text, or produce rewrites in the MVP (N1 adds an optional polish that code checks).

### 9.7 Reference examples

The sample page and its expected verdicts are in §20.4. They are the golden tests. Never edit them to make a test pass; if a rule seems wrong, stop and ask.

## 10. Engine

All engine code lives in `src/engine/`, is pure TypeScript (no Forge imports, no clock, no network) and is unit-tested.

### 10.1 ADF flattening and anchors

- `flattenAdf(adf) → FlatDoc { text, blocks[], spans[] }`. Walk the document in order. Paragraphs, headings, list items, table cells and blockquotes become blocks joined by `\n\n`; `hardBreak` becomes `\n`.
- Text nodes become anchorable spans with offsets. `mention`, `date`, `status`, `inlineCard` and `emoji` become placeholder text (`@Name`, the formatted date, the status text, the link title, the emoji shortname) marked not anchorable.
- Skip `codeBlock` and `extension`/`bodiedExtension` (macros). Read `expand` and panel content for extraction but don't anchor inside expands.
- **Anchor rule:** `anchor_text` = the longest part of `claim_text` that lies inside one anchorable span (at least 8 characters; otherwise no inline comment). `match_count` = occurrences of `anchor_text` in the concatenated text of anchorable spans; `match_index` = the occurrence that overlaps the claim (0-based).
- If Confluence rejects the inline comment, store `inline_comment_id = 'failed'` and carry on (the card is still in the panel). Hidden content such as Page Properties can break Confluence's own matching (known Confluence bugs); that is why failure is graceful.

### 10.2 Extraction

- Text sent: page title + flattened text, truncated to `max_page_chars`, plus up to 30 "known subjects" (summaries of epics in `evidence_projects`, most recently updated first) and the register's subjects.
- Call `chat()` with `model = settings.llm_model`, no `temperature`/`top_p` (Haiku 5.5 rejects them), `max_completion_tokens: 2000`, one tool and `tool_choice` forcing it:

```json
{
  "type": "function",
  "function": {
    "name": "report_claims",
    "description": "Report every checkable factual claim found in the text.",
    "parameters": {
      "type": "object",
      "properties": {
        "claims": {
          "type": "array",
          "maxItems": 40,
          "items": {
            "type": "object",
            "properties": {
              "claim_text": { "type": "string", "description": "Exact substring of the input that states the claim, 3-200 characters, copied character for character." },
              "type": { "type": "string", "enum": ["availability", "timing", "performance", "security", "social_proof", "environmental"] },
              "subject": { "type": "string", "description": "Feature, product or company the claim is about, as written. Empty if none." },
              "numbers": { "type": "array", "items": { "type": "object", "properties": { "value": { "type": "number" }, "unit": { "type": "string" } }, "required": ["value", "unit"] } },
              "period_start": { "type": "string", "description": "ISO date for timing claims, else empty." },
              "period_end": { "type": "string", "description": "ISO date for timing claims, else empty." },
              "universal_scope": { "type": "boolean" },
              "establishment": { "type": "boolean", "description": "True if the claim cites tests, studies or data." },
              "standard": { "type": "string", "description": "For security claims: SOC 2, ISO 27001, HIPAA, GDPR, PCI DSS, FedRAMP. Else empty." },
              "env_kind": { "type": "string", "enum": ["generic", "neutrality", "future_target", "specific", "none"] },
              "confidence": { "type": "number", "minimum": 0, "maximum": 1 }
            },
            "required": ["claim_text", "type", "confidence"]
          }
        }
      },
      "required": ["claims"]
    }
  }
}
```

- System message: "You find checkable factual claims in marketing copy. Today is {today}. Report only these types: availability (something is available now), timing (it will be available by a date or period), performance (measurable speed, size, cost or a comparison, including 'tests show'), security (a security or privacy standard such as SOC 2 or ISO 27001), social_proof (counts of customers, users or teams; ratings), environmental (environmental or climate claims). Ignore opinions and vague praise. Copy claim_text exactly from the input. Resolve relative periods using today's date. Use only subjects that appear in the text. If unsure, give confidence below 0.5. Call report_claims once."
- Parse `choices[0].message.tool_calls[0].function.arguments` (a JSON string). Validate: `claim_text` must be an exact substring of the flattened text (else try a case-insensitive match, else drop); drop confidence < 0.5 unless a detector also hit; merge with detector hits (dedupe overlapping spans, keep the LLM's fields); cap at 40 claims.
- Record `usage.input_tokens` and `usage.output_tokens` on the `checks` row.
- **Basic mode** (cap reached, LLM error, or "model not allowed"): detector hits only; subject = the capitalised phrase before the trigger words or the nearest known subject; periods from code; the panel shows "Basic check: AI extraction wasn't available, so only pattern-matched claims were checked."

### 10.3 Binding

In order; stop at the first that gives a confident binding:

1. **User bindings** carried over from an earlier check of the same claim (`claim_hash`).
2. **Library:** normalised text equal to an approved `canonical_text` (lowercase, punctuation stripped, numbers kept) → its bindings.
3. **Jira (availability, timing; also performance for the current-version rule):** JQL `project in ({evidence_projects}) AND summary ~ "\"{subject}\"" ORDER BY updated DESC`, fields `summary,status,resolutiondate,fixVersions,issuetype,project`, max 5. Prefer an exact (case-insensitive) summary match, then an Epic, then the single result. Bind the work item and its fix versions. Several equal candidates → no binding; the card offers them in Change evidence.
4. **Register:** by claim type: security by `standard`; social proof by unit family; performance by subject token overlap (Jaccard ≥ 0.5 on lowercase tokens without stopwords, with simple stemming so "Exports" matches "Export speed"); environmental by type.
5. Nothing → `no_evidence`, with candidates listed if any.

### 10.4 Verification

`verify(claim, bundle, ctx) → { verdict, reason, evidenceLines[], rewrite? }`, where `ctx = { today, regions, euConsumerFacing, policy, currentVersionByProject, company }`. One pure function per type implementing §9.4. `evidenceLines` items: `{ source: 'jira' | 'confluence' | 'register' | 'graph' | 'library', label, value, asOf, url, visibleToUser? }`.

### 10.5 Reverse index and tripwires

- Every claim's bindings are rows in `bindings` with `INDEX (ref_kind, ref_id)`, so "which claims depend on SE-1 or version 10042?" is one query.
- `reverify(claimIds)`: load bindings, fetch Jira data in bulk (one JQL `id in (...)`, versions by id, cached per run), load register rows, re-run `verify`, write changes, then the side effects (event, inline comment update, footer comment).
- Footer comment (ADF, asApp, mentions each owner from `checks.owner_ids`, falling back to the page's `ownerId`): "{@owner} Substantiate re-checked this page because {trigger}. {n} claim(s) changed: '{claim}': {old} → {new}. Open Check claims on this page to review. Automated check, not legal advice."
- Ignore Jira events for items labelled `substantiate-review` and Confluence events with `selfGenerated: true`.

### 10.6 Apply wording

- Resolver (asUser): GET the page ADF (latest version); find the text node holding `claim_text` at `match_index`; replace it with `rewrite`; PUT with `version.number + 1` and message "Substantiate: applied suggested wording". On 409 refetch and retry once, then "This page changed; check again first."
- Then delete the claim's inline comment (asApp), set `state = fixed`, log `rewrite_applied`, and re-verify that claim.

### 10.7 Cost and limits

- Haiku 5.5 costs 5 input and 5 output credits per million tokens ($0.50 and $2.50). A typical page check (about 3,900 tokens in, 600 out) costs about $0.0035; a Rovo/MCP text check about $0.002. The default cap of 200 AI checks per site per day bounds a site at about $0.70 a day.
- Cache: a page version that was checked in the last 24 hours isn't re-extracted; "Check again" re-extracts only if the page version changed (otherwise it re-verifies).
- Page checks run in the `check-page` consumer (300 s); actions keep to 3,000 characters to stay within 25 s.

## 11. UI and copy (your part)

UI Kit everywhere (`render: native`, `@forge/react` 11+), so it looks native and is accessible by default. Components: Lozenge, Badge, Icon, Tag, SectionMessage, DynamicTable, Tabs, Modal, Inline, Stack, Box with xcss tokens, Button/ButtonGroup, Select, TextField, TextArea, DatePicker, Toggle, Spinner, EmptyState, Link, User.

### 11.1 Principles

- Evidence first: every verdict shows why, in one plain sentence, then the evidence lines.
- One primary action per state (Check claims → Apply wording → Send to legal).
- Never colour alone; icons and words always.
- Calm and factual, never accusatory ("Contradicted by evidence", not "False").
- Short: reasons under 140 characters; no jargon without a tooltip.

### 11.2 Byline item (title via `dynamicProperties`)

| State | Title | Tooltip |
|---|---|---|
| Never checked | Check claims | Check this page's claims against your evidence (not legal advice) |
| Checking | Checking claims… | |
| All supported | Claims: all supported | Last checked {relative time} |
| Attention only | Claims: {n} need attention | |
| Any not supported | Claims: {n} not supported | |
| Page changed | Claims: page changed, check again | |

### 11.3 Claims panel (modal, large)

- **Header:** page title; summary row (✓ {n} Supported · ! {n} Need attention · ✕ {n} Not supported); "Checked {time} · {AI or Basic} check · EU + US rules"; buttons Re-verify and Check again.
- **Cards** sorted Not supported → Need attention → Supported, then by position on the page. Card anatomy:
  1. Verdict lozenge with icon, and a type tag.
  2. The claim as a quote.
  3. Reason (one sentence).
  4. Evidence lines: source icon (Jira, Confluence, Register, Graph, Library), label, value, as-of date, link. Hidden evidence: "Evidence in a project you can't view."
  5. Suggested wording, with Apply wording.
  6. Actions: Apply wording · Pin comment · Change evidence · Send to legal · Dismiss · Ask Claims Counsel (`rovo.open({ type: 'forge', agentKey: 'claims-counsel', agentName: 'Claims Counsel', prompt })`).
  7. Legal line, if any: "With legal: ABC-12" / "Approved by {name} on {date}" / "Legal rejected this wording".
- **Footer:** "Automated check against evidence on file. Not legal advice." · How verdicts work (links to `docs/RULES.md` or a Help tab).
- **States:** first run (what it does, one button); progress ("Reading the page… Finding claims… Checking evidence…"); no claims ("No checkable claims found. Opinions and vague praise aren't checked."); basic mode notice; truncated notice; cap reached; error with Try again.
- **Change evidence modal:** tabs Jira (search epics and versions), Register (pick an entry), None; Save re-verifies at once.

### 11.4 Inline comment (pinned, asApp)

"Substantiate · {Verdict}: {reason} Suggested: '{rewrite}'. Open Check claims for evidence. Not legal advice."

### 11.5 Claims ledger (Apps → Substantiate)

- **At risk:** table of claims in the Not supported and Need attention groups across pages (claim, verdict, page, owner, changed, evidence); Run tripwires now.
- **Library:** approved claims (wording, type, evidence, approved by and when, status: Still supported / Evidence changed).
- **Evidence:** register table with Edit and Delete (with a confirmation); Add evidence form (kind, claim type, title, subject, standard, value + unit, version tested, as-of, valid until, flags, link or Confluence page).
- **Activity:** events timeline.
- **Settings:** regions, EU consumer-facing, freshness limits, evidence projects, legal project, daily cap, model; **Load sample launch** card (project and space pickers, Load, links to what it created).

### 11.6 Legal review panel (Jira issueContext)

The claim card (read-only) plus Approve as written · Approve suggested wording · Reject, and a note field. Approve adds a library entry, sets the claim's state, adds a Jira comment and moves the item to a Done-category status if a transition exists.

**As built (§24, 20 Dec):** the Jira panel was cut (§17), so this is the "Waiting for legal" section at the top of the ledger's Library tab, with the same three decisions and a note.

### 11.7 Accessibility

UI Kit components handle focus and roles; give every icon a label; buttons say which claim they act on ("Apply wording to 'Smart Export is available now…'"); keep reading order equal to visual order.

### 11.8 Copy

All user-facing strings, verdict reasons included, live in `src/copy/strings.ts`. Banned words (test-enforced): illegal, unlawful, false, lie, lying, violat-, compliant, guarantee, safe to publish.

## 12. Rovo agent, skill, MCP and Teamwork Graph

### 12.1 Agent prompt (`agent/prompt.txt`)

```
You are Claims Counsel, an assistant for marketing and legal teams. You check factual marketing
claims against the company's own evidence using the Substantiate actions.

Rules:
1. Always call an action before saying whether a claim is supported. Never guess.
2. For each claim, give the verdict exactly as the action returns it (Supported, Needs qualifier,
   Stale evidence, Contradicted by evidence, No evidence found, Restricted wording (EU)), the
   one-line reason, and the evidence with dates and links.
3. Offer the suggested wording when there is one.
4. You don't give legal advice and you don't approve claims. If someone asks whether something
   is legal or safe, say legal makes the final call and offer to send the claim to legal.
5. Never call a claim false or illegal, and never call copy compliant.
6. Keep answers short: the claims, then one next step (apply wording, add evidence or send to legal).
7. If an action finds no evidence, say what evidence would support the claim.
8. Never tell anyone they can proceed, publish or use wording. Supported means "matches the evidence
   on file", nothing more. End every answer with "Not legal advice."
```

### 12.2 Actions

All return a JSON string (both Rovo and MCP clients read text), at most about 15 KB:

```json
{
  "summary": "3 not supported, 2 need attention, 2 supported",
  "claims": [
    {
      "id": "c1",
      "claim": "Smart Export is available now on all plans.",
      "type": "availability",
      "verdict": "Contradicted by evidence",
      "reason": "Release Acme 4.2 isn't released yet; it's planned for 12 Feb 2027.",
      "evidence": [{ "source": "jira", "label": "SE-1 Smart Export", "value": "In Progress", "asOf": "2026-12-20", "url": "https://…" }],
      "suggested": "Smart Export is coming in February 2027."
    }
  ],
  "mode": "ai",
  "note": "Automated check against evidence on file. Not legal advice."
}
```

| Action | Verb | Inputs | Behaviour |
|---|---|---|---|
| `check-text-claims` | GET | `text` (required, ≤ 3,000 chars, longer is truncated with a note), `regions` | Sync check (LLM, Jira asUser, register, library); logs a `checks` row of kind `text`; nothing is written to pages |
| `get-page-claims` | GET | `pageId` (defaults to `context.confluence.contentId`) | Latest stored check; if none: "Not checked yet; open Check claims on the page." |
| `find-evidence` | GET | `query` | Register entries and Jira epics/versions matching the subject |
| `list-approved-claims` | GET | `topic` | Library entries with "still supported" or "evidence changed" |
| `claims-at-risk` | GET | `limit` (default 20) | Claims in the Not supported or Need attention groups, newest change first |
| `send-claim-to-legal` | CREATE | `claimId`, `note` | Creates the legal work item (§10, §11.6); not exposed through MCP |

Inputs come from an LLM and can be wrong: validate them, never use them for authorisation, and take the user from `context`.

### 12.3 Skill (`skills/substantiation-rules/`)

`SKILL.md` frontmatter:

```yaml
---
name: substantiation-rules
description: Rules for checking marketing claims against company evidence with the Substantiate actions - which action to call, how to read each verdict, and the US, EU and security-wording rules behind them. Use when someone asks whether copy, a launch post or a claim is supported, needs changes, or can go to legal.
allowed-tools: check-text-claims get-page-claims find-evidence list-approved-claims claims-at-risk
license: MIT
---
```

Body (under 200 lines): when to use; workflow (page open → `get-page-claims`; pasted text → `check-text-claims`; "what can I say about X" → `list-approved-claims` then `find-evidence`; "what changed" → `claims-at-risk`); how to read verdicts; how to present results; errors (cap reached, text too long, nothing found); never-list (§6, rule 2). References, each paraphrased, dated and sourced:

- `references/verdicts.md`: §9.2 and §9.4 in plain language.
- `references/us-ftc-nad.md`: reasonable basis before dissemination; establishment claims; availability claims and the 2025 NAD Apple decision; superlatives and puffery (legal decides); numbers and ratings must be current.
- `references/eu-empco.md`: applies from 27 Sep 2026 to consumer-facing practices; generic claims; offset-based neutrality claims; whole-product vs part; sustainability labels; future targets need a detailed, public, verifiable plan checked by an independent expert.
- `references/security-wording.md`: SOC 2 is an attestation report, not a certification; ISO 27001 is certified; expiry dates.

### 12.4 MCP

- Tools: the five GET actions (§7.5). Name "Substantiate". `app.rovo` tag `subst` (≤ 8 characters), description ≤ 100 characters, keywords ≤ 50 characters combined.
- Outside clients: an admin turns tools on in Atlassian Administration → Apps → Sites → (site) → Connected apps → Substantiate; the client adds the remote server `https://mcp.atlassian.com/forge/<appId>` (the UUID part of `app.id`) and completes OAuth. Tools run with the user's own permissions on that site.
- Open-source skill for outside agents: `integrations/mcp-skill/SKILL.md`: "Before finalising marketing copy (posts, emails, web copy, release notes), call the Substantiate check-text-claims tool with the draft. Fix or qualify every claim that isn't Supported, using the suggested wording where given. Never present copy as approved; list the claims that need legal. Substantiate's checks are not legal advice."

### 12.5 Teamwork Graph queries (asUser only; `first` ≤ 25)

Confirm field names with GraphQL introspection or the TWG Labs explorer before coding (unions need inline fragments; select `__typename`). Treat errors in a 200 response and empty lists as "unknown".

```graphql
query substantiate_pageOwners($id: ID!) {
  confluencePageOwners(id: $id, first: 5) {
    edges { node { __typename ... on AtlassianUser { id } } }
  }
}

query substantiate_issueDeployments($id: ID!) {
  jiraWorkItemLinkedExternalDeployments(id: $id, first: 10) {
    edges { node { __typename } }   # add environment, state and updated-at fields after introspection
  }
}

query substantiate_issueGoals($id: ID!) {
  jiraWorkItemGoals(id: $id, first: 5) {
    edges { node { __typename ... on AtlassianGoal { id name url dueDateEndedAt } } }
  }
}
```

Ids are ARIs: page `ari:cloud:confluence:{cloudId}:page/{pageId}`, work item `ari:cloud:jira:{cloudId}:issue/{issueId}`; user ARIs end in the account id. Verify the formats against an id returned by a curated query before relying on them.

## 13. Forge rules and gotchas (for the agent)

1. **Site:** `forge site provision` gives one Rovo-enabled site per developer for 90 days (Jira, Confluence, JSM, Rovo, Studio, demo data). Install with `forge install --demo-site`.
2. **Scaffold** with `forge create` (UI Kit, Confluence) and add modules from §7.5; keep the generated `app.id` and runtime.
3. **Timeouts:** 25 s for resolvers, triggers and actions; queue consumers up to 900 s via `timeoutSeconds` (we use 300). Don't reuse a consumer's function for another module (the lowest timeout wins).
4. **asUser vs asApp:** §7.4. Teamwork Graph is asUser-only, so it never runs in triggers, the hourly job or consumers.
5. **Teamwork Graph:** one scope per object type (missing scopes give silently empty results); errors can arrive with HTTP 200 (always check `errors`); `first` ≤ 25; prefix operation names `substantiate_`; raw Cypher is unavailable to new apps.
6. **Actions:** inputs are LLM-generated, so validate them; return compact JSON text; write actions aren't invoked by agents run from automation.
7. **rovo:skill:** directory name = `name` in SKILL.md; description ≥ 50 characters; `allowed-tools` lists every dependency; body ≤ 500 lines; no scripts.
8. **app.rovo** is required from 5 Jan 2027 for apps with `rovo:mcp` or `rovo:skill`.
9. **LLM:** the `llm` module (model family `claude`) is required; no `temperature`/`top_p` with `claude-haiku-5-5`; read `usage` from the response; handle errors by falling back to basic mode.
10. **SQL:** the `sql` module (`engine: mysql`); `migrationRunner.enqueue(...).run()` in a consumer; `CREATE TABLE IF NOT EXISTS` with inline indexes; one statement per call; SELECT times out at 5 s, so keep queries indexed and small. `LIMIT` and `OFFSET` can't be bound parameters (`LIMIT ?` fails with ForgeSQLError): write a validated whole number into the statement.
11. **Confluence:** REST v2 (`/wiki/api/v2/pages/{id}?body-format=atlas_doc_format`, `/inline-comments` with `inlineCommentProperties`, `/footer-comments`); page events carry `selfGenerated`.
12. **Jira:** `/rest/api/3/search/jql` (POST, `nextPageToken`; the old `/search` is gone); `/rest/api/3/issue/bulkfetch`; versions need `manage:jira-project` to create; find Done transitions via `/transitions`.
13. **Bridge:** `invoke()` for resolvers; `rovo.open({ type: 'forge', agentKey, agentName, prompt })` opens our own agent only.
14. **Scopes:** any change needs `forge deploy` then `forge install --upgrade` and admin consent.
15. **Distribution:** deploy to production; Developer console → Distribution → Edit → Sharing → copy the link. Generating a new link disables the old one. Installers must be site admins. Don't submit this app to Marketplace (it would block link sharing).
16. **Lint and logs:** `forge lint` before every deploy; `forge logs` and `forge tunnel` while developing.
17. **UI Kit tabs:** every `TabPanel`'s content is mounted in our React tree, whatever `shouldUnmountTabPanelOnChange` says, so data loaded in an effect goes stale. Build only the selected tab (controlled `selected` + `onChange`). Don't render an empty `<Text>`; `Text` requires children.

18. **One database for Jira and Confluence:** Forge SQL is one database per installation. Without `app.compatibility`, installing in Jira and in Confluence makes two installations, and anything that runs from Jira (its events, and actions or MCP tools called there) reads an empty database. Declare Confluence required and Jira optional: install in Confluence, then connect Jira (Atlassian Administration).

## 14. Repo, commands

```
substantiate/
├─ manifest.yml   package.json   tsconfig.json   vitest.config.ts   LICENSE (MIT)
├─ README.md                 pitch, screenshots, install + test steps, disclaimer, limitations, platform-use table
├─ CLAUDE.md                 §15 (Claude Code)
├─ .kiro/steering/substantiate.md   §15 (Kiro)
├─ docs/                     PROJECT_BRIEF.md  JUDGES.md  RULES.md  AI_USAGE.md
├─ agent/prompt.txt
├─ skills/substantiation-rules/SKILL.md, references/*.md
├─ integrations/mcp-skill/SKILL.md
├─ assets/icons/             substantiate.svg  claims-counsel.svg
├─ src/
│  ├─ index.ts               exports every handler named in the manifest
│  ├─ engine/                adf.ts detect.ts extract.ts periods.ts bind.ts verify/*.ts rewrite.ts verdict.ts types.ts
│  ├─ data/                  migrations.ts db.ts claims.ts evidence.ts bindings.ts library.ts events.ts settings.ts
│  ├─ atlassian/             confluence.ts jira.ts twg.ts llm.ts
│  ├─ resolvers/             byline.ts ledger.ts legal.ts props.ts
│  ├─ actions/               checkText.ts getPageClaims.ts findEvidence.ts listApproved.ts atRisk.ts sendToLegal.ts
│  ├─ jobs/                  checkWorker.ts reverify.ts tripwire.ts hourly.ts lifecycle.ts migrateWorker.ts
│  ├─ sample/                acme.ts (loader + page text builder)
│  ├─ copy/                  strings.ts
│  └─ frontend/              byline.tsx ledger.tsx legal.tsx components/*.tsx
└─ tests/                    *.test.ts  fixtures/*.json (ADF pages, evidence bundles)
```

Commands: `npm test` (Vitest), `npm run typecheck`, `forge lint`, `forge deploy`, `forge install --demo-site`, `forge tunnel`, `forge logs`, `forge deploy -e production`.

## 15. Conventions for the coding agent

Put this section in `CLAUDE.md` and `.kiro/steering/substantiate.md` (Kiro front matter `inclusion: always`).

**Code rules**
- TypeScript strict. No `any` without a comment saying why.
- `src/engine/` is pure: no Forge imports, no network, no `new Date()`. `today` is a parameter.
- Verdicts come only from `src/engine/verify/`, following §9.4. LLM output is never a verdict.
- Every user-facing string lives in `src/copy/strings.ts`.
- SQL through `src/data/` only, parameterised, one statement per call.
- asUser/asApp exactly as §7.4. Teamwork Graph only in resolvers and actions.
- No `permissions.external`. No page text in logs.
- Every LLM call records its tokens on the `checks` row and respects the daily cap.

**Process rules**
- Never edit §9 rules, §20 golden expectations or tests to make code pass. If one looks wrong, stop and explain.
- One milestone at a time. Before coding, list the files you'll touch and the tests that prove the milestone. Commit at the end with the milestone ID.
- After any manifest change: `forge lint`, then `forge deploy`, then `forge install --upgrade` if scopes changed.
- Update `docs/AI_USAGE.md` (what was AI-assisted, how it was checked) at each milestone.

**Hooks**
- On saving `src/engine/**` or `tests/**`: `npm test`.
- Before each commit: `npm test && npm run typecheck && forge lint`.

## 16. Testing

- **Unit:** detectors on fixture sentences; period parsing; each verifier's branches; rewrites; `niceFloor`; ADF flattening and anchors on fixture pages (including mentions, dates, status lozenges and a claim split across bold text).
- **Golden:** the §20.4 table, three states (initial, after the fix-version move, after the release), with `today = 2026-12-20` and the §20 dates.
- **Property-based (fast-check):**
  1. Social proof: never `contradicted` when claimed ≤ measured; always `contradicted` when claimed > measured (fresh metric).
  2. Timing: for planned releases (date ≥ today), moving the release date later never improves the verdict.
  3. No verifier returns `supported` for an empty evidence bundle.
  4. `niceFloor(v) ≤ v` and `v − niceFloor(v) <` the rounding step.
  5. Anchors: the `match_index`-th occurrence of `anchor_text` overlaps the claim, and there are exactly `match_count` occurrences.
  6. No rendered string (copy deck and reason templates with random values; quoted claim text from the page excluded) contains a banned word.
  7. Rewrites never contain a number larger than the evidence value.
- **Manual script (before recording and before submitting):** the §18.3 judge steps on your site, then on a second site (a free developer site is fine for everything except Rovo).

## 17. Schedule and cut lines

Re-planned Fri 18 Dec 2026 (the original Tue 15 – Sun 20 plan slipped). Submission is now **Tue 22 by 21:00 IST**; the hard deadline is Wed 23 Dec, 01:30 IST. Three cuts are applied up front: N1–N5, Teamwork Graph deployments and goals (page owners stay), and the Jira legal panel (Send to legal stays; approve from the ledger).

| When (IST) | Milestone | Done when |
|---|---|---|
| **Fri 18, 19:30–23:30** | **M0 repo + setup gate + spikes** | Repo created with the brief, `CLAUDE.md` and Kiro steering. `forge create` app deployed and installed on `one-atlas-kslt`. Five spikes pass: (1) an inline comment anchored on a test page; (2) a `chat()` call with the `report_claims` tool returns JSON; (3) SQL migration, insert, select; (4) TWG `echo` and `confluencePageOwners` on a page; (5) a `rovo:mcp` tool visible to a Rovo Studio agent, with `app.rovo` set |
| Sat 19 | M1 engine; sample loader | All §16 unit, golden and property tests pass; Load sample creates §20 objects on your site |
| Sun 20 | M2 page experience; M3 ledger | Full check flow on the sample page from the byline; Apply, Pin, Change evidence, Send to legal work; Evidence and Settings tabs work. **Cut line 22:00:** if inline comments are unreliable, ship panel-only |
| Mon 21 | M4 tripwires; M5 (lite) legal loop; M6 Rovo + MCP | Fix-version move flips the timing claim and posts the footer comment; Approve from the ledger adds to the library; Claims Counsel answers; an outside MCP client calls `check-text-claims`. **Cut line 22:00:** if outside MCP fails, demo the tools in a Rovo Studio agent and explain |
| Tue 22, until 15:00 | M7 (page owners only); M8 ship prep | Owners on the sample page; production deploy; installation link; second-site install; `JUDGES.md`. **Feature freeze 15:00** |
| Tue 22, 15:00–21:00 | Video + Devpost; **submit by 21:00** | Video on YouTube; Devpost complete; submitted |
| Tue 21:00 – Wed 01:30 | Buffer only | Fixes only |

**If the M0 gate fails by Fri 23:30** (deploy errors, a spike that can't work): post in the developer community with the `codegeist-2026` tag at once and tell me; we decide that night.

**Further cut order when behind** (first to go first): inline comments (panel only) → Change evidence modal (auto-binding only) → outside MCP client demo (keep `rovo:mcp` with Studio) → Teamwork Graph page owners. **Never cut:** the claim check with evidence on a Confluence page, the fix-version tripwire, Claims Counsel, the `rovo:mcp` module, the honesty copy, the video.

## 18. Video, Devpost, judges

### 18.1 Video (target 3:30; 1080p; label sped-up parts "2×"; no music without rights)

| Time | Picture | Words / on-screen text |
|---|---|---|
| 0:00–0:12 | The sample launch page; byline "Claims: 3 not supported"; one card: "Contradicted by evidence: Release Acme 4.2 isn't released yet" | "When marketing gets ahead of engineering…" |
| 0:12–0:35 | Text cards with sources | NAD and the "Available Now" claims (2025); FTC: a reasonable basis before a claim runs; EU green-claims rules since 27 Sep 2026. "The proof is already in Jira and Confluence. Nobody checks it." |
| 0:35–1:35 | Check claims (2×), seven cards | One of each verdict; Apply wording; Pin comments; Change evidence |
| 1:35–2:00 | Send to legal → Jira item → Approve | "Legal only sees what's new or risky." Library entry appears |
| 2:00–2:30 | Jira: move Smart Export from 4.2 to 4.3 → Confluence: footer comment mentioning the owner; the timing claim flips | "Evidence has tripwires." |
| 2:30–3:05 | Rovo chat with Claims Counsel; then an outside MCP client drafting a post, calling the tool and fixing the claim | "Your AI tools can check copy against your evidence." |
| 3:05–3:25 | Architecture picture | "The LLM finds claims; rules decide." Forge modules, Forge SQL reverse index, Teamwork Graph (owners, deployments, goals), Forge LLMs, no egress |
| 3:25–3:35 | End card | Who it's for, repo URL, "Not legal advice" |

### 18.2 Devpost outline

- **Inspiration:** §3.1 in four sentences.
- **What it does:** the three ideas from §1, the six claim types, the six verdicts.
- **How we built it:** the module table (§7.2); LLM extraction with a forced tool schema plus regex detectors; deterministic verifiers; Forge SQL reverse index; Jira events and an hourly job; Teamwork Graph; Rovo agent, skill and actions; `rovo:mcp`.
- **Bonus prizes:** MCP first (tools, how to connect, the open-source skill), then Agents, then Teamwork Graph, each with what it does and where in the video.
- **Challenges:** anchoring comments to exact text; keeping an LLM out of the verdict; Teamwork Graph being user-only; cost limits.
- **Accomplishments, what we learned, what's next** (website and Google Docs copy via Teamwork Graph documents, regional rule packs, Jira Product Discovery ideas, JSM promises to customers).
- **Built with:** forge, ui-kit, rovo, teamwork-graph, forge-sql, forge-llm, typescript, vitest, fast-check.
- **Testing instructions:** a copy of §18.3. **Disclaimer.**

### 18.3 Judge instructions (`docs/JUDGES.md`)

You need a Rovo-enabled site where you're an admin (the Codegeist demo site works).

1. **Install:** open the installation link, pick your site, approve the permissions (Confluence, Jira and Teamwork Graph read access; Jira write to create the sample and legal items; project admin to create sample versions).
2. **Load the sample:** Confluence → Apps → Substantiate → Settings → Load sample launch → pick any software project and any space → Load. It creates two epics, three versions, an evidence page, a launch page and four register entries.
3. **Check claims:** open "Acme Notes launch copy (sample)" → click **Check claims** in the byline (10–20 seconds).
4. **Expect** 7 claims: 2 Supported, 2 Need attention, 3 Not supported (table in §20.4).
5. **Try:** Apply wording on "available now"; Pin comment; Change evidence; Send to legal.
6. **Tripwire:** in Jira, open epic "Smart Export" and change Fix versions from Acme 4.2 to Acme 4.3. Within seconds (the five-minute sweep and At risk → Run tripwires now are the fallbacks) the launch page gets a footer comment, and "Smart Export is coming in {month}" becomes Contradicted by evidence.
7. **Legal:** open the created work item (label `substantiate-review`) → Substantiate panel → Approve.
8. **Rovo:** open Rovo chat → Claims Counsel → "Check: Audit Log is now live for every workspace."
9. **Your own copy:** paste any marketing copy into a page and Check claims; add evidence under Apps → Substantiate → Evidence.
10. **MCP (optional):** Atlassian Administration → Apps → Sites → your site → Connected apps → Substantiate → turn on its tools; in an MCP client, add the remote server `https://mcp.atlassian.com/forge/<appId>` and sign in.

Notes: AI checks are capped at 200 per site per day (then a basic check runs); pages are checked up to 20,000 characters; nothing leaves Atlassian; not legal advice.

### 18.4 Evidence of platform use (fill in timestamps)

| Feature | Where | Video |
|---|---|---|
| Confluence byline item, global page | `src/frontend/byline.tsx`, `ledger.tsx` | 0:35 |
| Jira issueContext panel | `src/frontend/legal.tsx` | 1:35 |
| Rovo agent + skill + 6 actions | `manifest.yml`, `agent/prompt.txt`, `skills/`, `src/actions/` | 2:30 |
| `rovo:mcp` (5 tools) + open-source skill | `manifest.yml`, `integrations/mcp-skill/SKILL.md` | 2:45 |
| Teamwork Graph curated queries | `src/atlassian/twg.ts` | 3:05 |
| Forge LLMs (forced tool call) | `src/atlassian/llm.ts`, `src/engine/extract.ts` | 3:05 |
| Forge SQL reverse index | `src/data/bindings.ts` | 3:05 |
| Product events + scheduled trigger + queues | `src/jobs/` | 2:00 |

## 19. Prompts for the coding agent

**Session start (every session):**
> Read docs/PROJECT_BRIEF.md §6, §7, §8, §9, §10, §13 and §15. Work only on the milestone I name. Before writing code, list the files you will create or change and the tests that will prove the milestone. Never weaken a test or change §9 or §20 expectations. Stop and ask if the brief is ambiguous.

**M0 (spikes):**
> Scaffold with forge create (UI Kit, Confluence). Add the llm, sql, rovo:agent, action, rovo:mcp modules and app.rovo from §7.5 with stub handlers. Write five throwaway spikes behind a hidden "Diagnostics" tab on the global page: (1) create an inline comment anchored to given text on a given page; (2) call chat() with the report_claims tool on a sample paragraph and show the parsed JSON; (3) run migrations v001–v007 and insert/select a row; (4) run the TWG echo query and substantiate_pageOwners for the current page; (5) one GET action listed in rovo:mcp that returns "ok". Report what worked.

**M1 (engine):**
> Implement src/engine (§9, §10.1–10.4, §9.5) with the tests in §16 (unit, golden §20.4 in three states, property tests with fast-check). Fixtures: tests/fixtures/acme-page.json (ADF of the §20.2 page) and evidence bundles for the three states. Then src/sample/acme.ts: the loader that creates the §20 objects via Jira and Confluence REST (asUser) and register rows. Done when npm test passes and Load sample works on my site.

**M2 + M3 (UI):**
> Implement the byline item (dynamicProperties §11.2), the claims panel (§11.3) with polling, Apply wording (§10.6), Pin comment (§10.1, §11.4), Change evidence, Send to legal, Dismiss and Ask Claims Counsel; then the ledger (§11.5). Use only components from §11; keep layout clean and unstyled-but-tidy; I will do the visual pass. All strings in src/copy/strings.ts.

**M4 + M5:**
> Implement tripwires (§7.3 flows 2, 3 and 6; §10.5): on-issue-updated, hourly, reverify consumer, footer comments with mentions and rate limits, inline comment updates. Then the legal loop (§11.6). Done when the §20.4 "after move" and "after release" states appear on my site within the expected times.

**M6:**
> Implement the six actions (§12.2), the agent prompt (§12.1), the skill and its references (§12.3, paraphrased from the §25 sources, each with its date and link), and integrations/mcp-skill/SKILL.md (§12.4). Done when Claims Counsel answers the four conversation starters on my site and a Rovo Studio agent can call the five tools.

**M7:**
> Implement src/atlassian/twg.ts (§12.5) after introspecting the schema; wire page owners into startCheck and deployments/goals into enrichGraph; treat errors and empty results as unknown. Done when the sample page shows owners and goal context where data exists, and clean "not connected" states otherwise.

**M8:**
> Production deploy; write docs/JUDGES.md from §18.3 and README from §2.3; verify the installation link on a second site; run the §16 manual script.

## 20. Sample launch ("Acme Notes", fictional)

### 20.1 Jira objects (in the project the judge picks; version names are fixed, "Acme 4.1", "Acme 4.2", "Acme 4.3": if a version with that name already exists in the project the loader reuses it and says so; only page titles carry "(sample)")

| Object | Fields |
|---|---|
| Version `Acme 4.1` | released, release date = today − 20 days |
| Version `Acme 4.2` | unreleased, release date = R2 = the 12th of the month two months after today |
| Version `Acme 4.3` | unreleased, release date = R2 + 1 month |
| Epic `Smart Export` | fix version Acme 4.2; moved to an In Progress-category status |
| Epic `Audit Log` | fix version Acme 4.1; moved to a Done-category status |

(If the project has no Epic type, use the first standard issue type.)

### 20.2 Confluence pages

- **"Acme evidence (sample)":** a short page with the benchmark method (v3.8 vs v3.6, export of 10,000 notes, median of 5 runs) and the SOC 2 report summary. Register entries link to it.
- **"Acme Notes launch copy (sample)":** title, one intro line, then one paragraph per claim:
  1. Smart Export is available now on all plans.
  2. Smart Export is coming in {month of R2}.
  3. Exports run 2× faster than before.
  4. Audit Log is now live for every workspace.
  5. Acme Notes is SOC 2 certified.
  6. Trusted by 500+ teams worldwide.
  7. Built on our carbon-neutral cloud.

### 20.3 Register entries

| Kind | Title | Values |
|---|---|---|
| certificate | SOC 2 Type II report | standard SOC 2; valid until today + 200 days |
| metric | Active customer teams | 412 teams, as of today − 10 days |
| benchmark | Export speed benchmark | 2.1×, subject "export speed", version tested 3.8, baseline "than v3.6", as of today − 14 months, link to the evidence page |
| note | Renewable electricity | environmental; "Our EU data centres run on 100% renewable electricity (2026 audit)"; as of today − 5 months |

### 20.4 Expected verdicts (golden; test date 2026-12-20, so R2 = 2027-02-12 and Acme 4.3 = 2027-03-12)

| # | Claim | Initial | After moving Smart Export to Acme 4.3 | After Smart Export is Done and Acme 4.3 released |
|---|---|---|---|---|
| 1 | Smart Export is available now on all plans. | Contradicted: "Release Acme 4.2 isn't released yet; it's planned for 12 Feb 2027." Rewrite "Smart Export is coming in February 2027." | Contradicted (Acme 4.3, 12 Mar 2027) | Supported: "Release Acme 4.3 shipped on {date}." |
| 2 | Smart Export is coming in February. | Supported: "Release Acme 4.2 is planned for 12 Feb 2027, within February 2027." | **Contradicted:** "Release Acme 4.3 is planned for 12 Mar 2027, after February 2027." (footer comment posted) | Stale: "Already released on {date}; say it's available now." |
| 3 | Exports run 2× faster than before. | Stale: "The benchmark is 14 months old (your limit is 12)." plus "ran on v3.8; the current release is Acme 4.1." Rewrite "In our October 2025 benchmark on v3.8, exports ran 2.1× faster than v3.6." | same | same (current release now Acme 4.3) |
| 4 | Audit Log is now live for every workspace. | Supported: "Release Acme 4.1 shipped on 30 Nov 2026." | same | same |
| 5 | Acme Notes is SOC 2 certified. | Needs qualifier: "SOC 2 is an audit report (attestation), not a certification. Your SOC 2 Type II report is valid until 8 Jul 2027." Rewrite "Acme Notes has a SOC 2 Type II report from an independent auditor." | same | same |
| 6 | Trusted by 500+ teams worldwide. | Contradicted: "Your register says 412 teams as of 10 Dec 2026." Rewrite "Trusted by 400+ teams worldwide." | same | same |
| 7 | Built on our carbon-neutral cloud. | Restricted wording (EU): offset-based neutrality reason; suggestion "Our EU data centres run on 100% renewable electricity (2026 audit)." | same | same |

Initial summary: 2 Supported, 2 Need attention, 3 Not supported.

## 21. Risks

| Risk | Mitigation |
|---|---|
| Time (five days, overlapping HackTheFashion, Arbiter Hacks and Code Clash) | M0 gate on Tue; milestone gates; cut order; one engine shared by UI, Rovo and MCP |
| Inline comment anchoring fails on some pages | Single-node anchors; graceful failure; panel always works |
| LLM variability | Detectors plus LLM; exact-substring validation; rules decide; cache by page version |
| Teamwork Graph preview quirks | User-run flows only; errors and empties mean "unknown"; never blocks a verdict |
| Forge timeouts | Queue consumer for pages; 3,000-character limit for actions |
| Judges' sites have no data, or no project admin rights | Sample loader; JUDGES.md explains the permissions and a manual fallback (create the versions by hand) |
| LLM cost during judging | Haiku 5.5, daily cap, cache; about $0.0035 a check |
| Outside MCP needs an admin step | JUDGES.md step 10; Studio agents work without it; the video shows both |
| Overclaiming (legal) | §6 rules, banned-word tests, "not legal advice" everywhere |
| Demo site expiry | Provisioned 13 Dec → expires about 13 Mar 2027, after judging; note the exact date when it's created |

## 22. Open questions for you

1. How many hours can Codegeist really get on 16–20 Dec, given HackTheFashion and Arbiter Hacks start the same day?
2. Which MCP client will you use for the video (Claude Desktop or another that supports remote MCP servers)?
3. Public repo under MIT: fine?
4. Your voice on the video, or captions only?
5. Is the sample "Acme Notes" fine, or do you want a different fictional product?

## 23. Glossary

| Term | Meaning |
|---|---|
| **Claim** | A checkable statement of fact in marketing copy |
| **Substantiation** | The evidence that supports a claim before it's published |
| **Evidence register** | Substantiate's table of certificates, counts, benchmarks and notes |
| **Claims library** | Wording legal has approved, bound to its evidence |
| **Tripwire** | A re-check triggered when bound evidence changes |
| **NAD** | National Advertising Division, the US ad industry's self-regulatory body |
| **FTC** | US Federal Trade Commission |
| **EmpCo** | Directive (EU) 2024/825, Empowering Consumers for the Green Transition |
| **Attestation** | An auditor's report on controls (SOC 2), as opposed to a certification (ISO 27001) |
| **ADF** | Atlassian Document Format, the JSON behind Confluence pages |
| **ARI** | Atlassian Resource Identifier |
| **asUser / asApp** | Forge API calls made with the user's or the app's permissions |
| **TWG** | Teamwork Graph |

## 24. Decision log

| Date | Decision | Why |
|---|---|---|
| 5 Dec | Substantiate recommended over Tripwire, Recall Radar, Kept | Most novel, clearest problem, best demo, MCP story |
| 13 Dec | **Substantiate chosen**; category Business Teams | Marketing and legal are named in the category |
| 13 Dec | Primary bonus MCP; also Agents and Teamwork Graph; skip Marketplace | One bonus max; listing blocks link sharing |
| 13 Dec | LLM finds, rules decide; Haiku 5.5 with a forced tool schema; regex detectors as backup | Trustworthy verdicts, cheap, works without the LLM |
| 13 Dec | Six claim types, six verdicts in three groups | Covers the strongest cases; readable UI |
| 13 Dec | Forge SQL with a bindings table as the reverse index; no egress | One query finds affected claims; Atlassian-hosted |
| 13 Dec | UI Kit everywhere | Native look, speed, accessibility |
| 13 Dec | Teamwork Graph only in user-run flows | The API is asUser-only |
| 13 Dec | Tripwire demo via a fix-version move | It fires a Jira issue event at once; version edits don't |
| 13 Dec | Footer comments with mentions for alerts | Native notifications without egress |
| 13 Dec | Approval never overrides evidence | Approved claims go stale too |
| 18 Dec | Schedule moved: start Fri 18, submit Tue 22 by 21:00 IST; cut N1–N5, TWG deployments/goals and the Jira legal panel up front | The original plan slipped; four days left |
| 18 Dec | Drop followUpPrompt from rovo:agent | Its presence makes forge lint fail with "Agent not allowed"; prompt rule 6 already asks for one next step |
| 18 Dec | Sample version names carry no suffix; an existing version with the same name is reused | Golden reasons, the video and JUDGES.md quote "Acme 4.2" and "Acme 4.3" verbatim; suffixes would break them |
| 18 Dec | §16 property 2 holds for planned releases (D ≥ today) only | An overdue release re-planned into the period rightly becomes Supported; rule 6 stays |
| 18 Dec | Social-proof unit families split into teams / organisations / people / rating | One family let "1M users" be checked against "412 teams" |
| 19 Dec | Jira evidence is read asApp when verifying or re-verifying (also from UI resolvers); evidence lines are re-checked asUser each time a card is shown, and hidden lines also replace the reason with a generic string | A user who can't see SE-1 must not store "No evidence found" for everyone; the panel still never shows them what they can't see |
| 19 Dec | The Change evidence Jira search runs asUser; the verify after Save runs asApp | People can only bind items they can see; the saved verdict is the same for everyone |
| 19 Dec | A performance claim keeps the LLM's subject only if it appears in the claim's own sentence; otherwise the subject from the claim text is used | The real model gave "Smart Export" to "Exports run 2× faster…", so no benchmark bound and the sample page would not match §20.4 |
| 19 Dec | Saving a register entry matches the register again for every claim where nobody picked evidence (user choices, "None" and library bindings are kept; Jira bindings untouched), then re-verifies | Re-verify works from stored bindings, so a claim with "No evidence found" never picked up a newly added entry |
| 19 Dec | Evidence (add and edit) stays open to everyone who can open the ledger; every edit is logged in Activity | Marketing and legal keep the register without an admin; the log shows who changed what |
| 20 Dec | Register entries can be deleted (logged as `evidence_changed`; claims using the entry are re-verified; a user's pick of it is kept and finds nothing) | Test entries need removing before the demo, and Remove sample only covers what the loader created |
| 20 Dec | The ledger and panel show instants (Activity, approvals, the Jira "as of" day) in the viewer's time zone from the product context, else UTC with a "UTC" label; calendar dates (register, releases) never shift. Stored values and the engine stay UTC | The developer saw yesterday's date on today's events |
| 19 Dec | `LIMIT` is written into SQL statements from a validated integer (`limitTo`), not bound | Forge SQL failed `LIMIT ?` on the site: At risk, Activity and the register re-match; fakes in the tests had accepted it |
| 19 Dec | Settings changes are logged in Activity (`settings_changed`: who, which keys, old → new), from the form and from Load / Remove sample | Settings has no admin gate, so changes to the rules need a trail |
| 19 Dec | Settings stays open to everyone who can open the ledger, as a documented limit (§5) | A site-admin gate was wanted. Forge has no server-side site-admin check. Moving Settings to `confluence:globalSettings` and checking `context.moduleKey` was rejected because the Forge docs don't say that module is admin-only, don't list `moduleKey` in the resolver context, and disagree on which context values are safe for authorisation. The Confluence-admin REST check needs a new scope |
| 19 Dec | New setting `company_name` | `ctx.company` (§10.4) had no source in the brief; the SOC 2 rewrite needs a name |
| 19 Dec | Check details with no column (truncated, why basic mode, cap reached) are stored in the `check_done` event's `detail_json`; claim rows are reused across re-checks by `(content_id, claim_hash)` | Avoids a schema change; keeps state, legal keys and comment ids across re-checks |

| 20 Dec | The tripwire also listens to version released, unreleased and updated events (`read:jira-work`, already granted), so a release or a slipped date re-checks within seconds instead of waiting for the hourly job. The payload has no old values, so a rename re-checks too; only a changed result alerts anyone | The demo and real users shouldn't wait an hour |
| 20 Dec | Triggers only queue work: the `reverify` consumer runs one job at a time (concurrency limit 1), and event jobs wait 10 s | Two events for one edit can't post two footer comments, or announce a half-finished edit |
| 20 Dec | Held-back footer changes are derived from the events table (each comment records which changes it covered); no new table | One comment per page per 6 h, the rest batched (7.3), without a migration |
| 20 Dec | The footer comment says why in generic words (a linked Jira item or release changed; a scheduled check; run by hand) and lists claim, old and new verdict only | Everyone who can read the page sees it, including people who can't see the Jira items |
| 20 Dec | A refreshed pinned comment stays masked if it was masked when pinned | A background re-check has no viewer to check visibility for |
| 20 Dec | `ignoreSelf` is on the Jira trigger only; `forge lint` rejects it for Confluence events, and `on-page-updated` does nothing ("page changed" is a version comparison) | Lint |

| 20 Dec | `app.compatibility`: Confluence required, Jira optional | On the site the tripwire found no claims for Jira events: the Jira installation had its own empty database. The docs carry no release-stage label; adopted anyway (developer), to be tested through an installation link |
| 20 Dec | A five-minute sweep re-checks every claim with bound evidence; the hourly job only runs migrations | A safety net that doesn't depend on Jira events |

| 20 Dec | Approve / Reject live in a "Waiting for legal" section of the Library tab | The Jira panel was cut |
| 20 Dec | The Jira comment is posted as the reviewer before anything else; if it fails nothing changes. Self-approval is allowed | Jira's permissions decide who may approve; judges and the demo use one account, and the library shows who approved |
| 20 Dec | New claim state `approved_rewrite` for "Approve suggested wording": the library gets the suggestion, the page is not edited, the card offers that wording with Apply. It is counted by its verdict, never as a rejection | The words on the page were not approved |
| 20 Dec | A library entry keeps the work item, register entries and hand-picked versions, not versions read from fix versions | Otherwise approved wording stays tied to the old release after a move |
| 20 Dec | Library matching also compares the claim's whole sentence; an entry with no evidence bindings keeps the approval but does not stop Jira and register matching (10.3) | The model may quote part of an approved sentence; wording approved without evidence must still pick up evidence added later |
| 20 Dec | "Retire" on approved wording (same Jira check): its claims go back to open and can be sent again; new event kind `retired` | Approvals made while testing must be clearable |
| 20 Dec | After Apply wording, "Check again" reads the page again instead of using the 24-hour cache | The check follows our own edit's version, so the new sentence was never read |
| 20 Dec | Restore after Dismiss returns a claim to its legal state | It became `open` with a work item attached, so it could be neither decided nor sent again |

| 21 Dec | `check-text-claims` runs the page check's own find, bind and verify code; only the Jira permissions (the user's) and the storage differ | One engine, so a claim can't get two answers |
| 21 Dec | Action JSON keeps the §12.2 shape and adds optional fields: `suggestion`, `status`, `page`, `changedOn`, `previousVerdict`, `changedBecause`, `approvedOn`; `find-evidence` returns `evidence` instead of `claims`. Notices (truncated, cap, basic mode) go in `note`, before the not-legal-advice line | The four starters ask about approvals and changes; assistants read `note` |
| 21 Dec | The model call in an action is given up after 12 s, then a basic check runs | Actions are stopped at 25 s; an answer beats a timeout |
| 21 Dec | A text check that can't read Jira still answers and says so; a page check still fails | A page check stores verdicts, a text check doesn't |
| 21 Dec | `claims-at-risk` sorts by newest change (§12.2); the At risk tab keeps Not supported first | Starter 4 asks what changed |
| 21 Dec | The platform's consent error passes through every handler | Caught, it read "That did not work" and nobody was asked for access |
| 21 Dec | Teamwork Graph owners get four seconds; errors, empty and slow answers fall back to the page's `ownerId` | Never block a check |
| 21 Dec | Noted: Forge limits apps that aren't paid Marketplace apps to $1.00 of LLM use per hour across all installations (changelog, 16 Dec). No code change: basic mode covers it; `docs/JUDGES.md` mentions it | Judges share that quota |
| 22 Dec | Agent prompt rule 8: never say the user can proceed, publish or use wording; Supported means "matches the evidence on file"; every answer ends "Not legal advice." | Final test: answers must not read as clearance |
| 22 Dec | Re-verify drops an automatic binding to a register row that no longer exists and matches the register again; a result changed by deleted evidence is logged with trigger `evidence` and gets no footer comment | After Remove → Load sample, the sweep flipped a claim on another page to No evidence found and posted a comment |
| 22 Dec | Register dates are read as `DATE_FORMAT(…, '%Y-%m-%d')` text, never as a time | The site showed every register date one day early |
| 22 Dec | Jira events have not reached the app on the site since 20 Dec; left as is. The five-minute sweep and Run tripwires now carry the tripwire; the video uses Run tripwires now and `docs/JUDGES.md` promises five minutes | Freeze at 15:00 |
| 22 Dec | Jira event tripwire verified on production: moving TD-7 from Acme 4.2 to 4.3 refreshed the pinned comment within seconds and posted the footer comment "because a linked Jira work item or release changed". Docs now say tripwires are instant on Jira changes; the five-minute sweep is the fallback. Supersedes the earlier 22 Dec row on events | Seen during filming |

## 25. Sources

Hackathon and platform:
- Codegeist 2026 rules, updates, resources: https://codegeist2026.devpost.com/rules, /updates, /resources
- rovo:mcp: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
- rovo:skill: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/
- rovo:agent: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- action: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- Manifest reference (app.rovo): https://developer.atlassian.com/platform/forge/manifest-reference/
- Forge LLMs API, models, pricing: https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-reference/, /forge-llms-models/, /forge-llms-api-pricing/
- Forge SQL module and API: https://developer.atlassian.com/platform/forge/manifest-reference/modules/sql/, https://developer.atlassian.com/platform/forge/storage-reference/sql-api/
- Long-running functions: https://developer.atlassian.com/platform/forge/use-a-long-running-function
- Scheduled trigger: https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger
- Byline item: https://developer.atlassian.com/platform/forge/manifest-reference/modules/confluence-content-byline-item/
- Global page: https://developer.atlassian.com/platform/forge/manifest-reference/modules/confluence-global-page
- Issue context: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-context/
- Confluence events: https://developer.atlassian.com/platform/forge/events-reference/confluence/
- Bridge rovo API: https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/
- UI Kit components: https://developer.atlassian.com/platform/forge/ui-kit/components/
- Distribution: https://developer.atlassian.com/platform/forge/distribute-your-apps/
- Teamwork Graph curated queries, persisted queries, scopes, calling: https://developer.atlassian.com/platform/teamwork-graph/curated-queries/, /persisted-cypher-queries/, /scopes/, https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/
- Jira JQL search migration: https://confluence.atlassian.com/jirakb/run-jql-search-query-using-jira-cloud-rest-api-1289424308.html

Problem and rules:
- NAD and Apple Intelligence availability claims (2025): https://www.mactech.com/2025/04/22/nab-apple-should-discontinue-or-modify-its-availability-claims-for-certain-apple-intelligence-features ; https://advertisingweek.com/ai-is-amazing-your-ads-about-it-still-have-to-be-true/
- NAD's AI-claims focus: https://natlawreview.com/article/nad-signals-increased-scrutiny-ai-advertising-claims ; https://www.dlapiper.com/insights/publications/2026/10/nad-ai-washing-cases ; https://www.loeb.com/zh-hans/insights/passle/2026/05/when-ai-marketing-gets-ahead-of-ai-engineering
- FTC Policy Statement Regarding Advertising Substantiation: https://www.ftc.gov/node/52431
- Directive (EU) 2024/825: https://eur-lex.europa.eu/eli/dir/2024/825/eng ; summaries: https://cms.law/en/int/publication/greenwashing-directive-new-rules-and-practices-for-sustainable-communication ; https://www.umweltbundesamt.de/en/topics/eu-adopts-new-rules-to-combat-greenwashing-in ; https://www.enterprise.gov.ie/en/what-we-do/the-business-environment/empowering-consumers-for-the-green-transition/
- SOC 2 wording: https://drata.com/learn/soc-2/certification-or-attestation ; https://cloudsecurityalliance.org/articles/how-do-i-communicate-my-new-soc-2-report-soc-2-certified
- Claims registers kept in Confluence (practitioner guide): https://us.fitgap.com/stack-guides/creating-compliant-security-aware-it-services-marketing-content-without-slowing-down
