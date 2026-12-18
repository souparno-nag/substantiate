# AI usage

What was AI-assisted in this project and how it was checked. Updated at each milestone.

| Milestone | Tool | What it did | How it was checked |
|---|---|---|---|
| M0 | Claude Code | Scaffolded the §7.5 manifest (minus the cut Jira panel, the deployment/goal scopes and `followUpPrompt`), stub handlers, migrations v001–v007, and five throwaway diagnostic spikes in `src/diagnostics/`. Bisected the "Agent not allowed" lint error to `followUpPrompt` with nine small deploys | `npm test` (migration list and single-statement check), `npm run typecheck`, `forge lint`; deployed to development and installed in Confluence and Jira on `one-atlas-kslt`. All five spikes run by hand from the Diagnostics tab by the developer on `one-atlas-kslt`, 18 Dec, and passed: (1) inline comment created (201), anchored on the exact text; (2) `report_claims` returned 4 parsed claims on `claude-haiku-5-5` (1,268 in / 478 out tokens); (3) migrations ran, insert and select returned the same row; (4) TWG echo and `confluencePageOwners` returned data with `errors` null; (5) the Substantiate tools appear in Rovo Studio, labelled "(development)". Findings for M1 and M6 are in `docs/M1_NOTES.md`. Manifest keys and SDK typings checked against the installed `@forge/*` packages |
