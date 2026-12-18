# AI usage

What was AI-assisted in this project and how it was checked. Updated at each milestone.

| Milestone | Tool | What it did | How it was checked |
|---|---|---|---|
| M0 | Claude Code | Scaffolded the §7.5 manifest (minus the cut Jira panel and the deployment/goal scopes), stub handlers, migrations v001–v007, and five throwaway diagnostic spikes in `src/diagnostics/` | `npm test` (migration list and single-statement check), `npm run typecheck`, `forge lint`, deployed to development and installed in Confluence and Jira on `one-atlas-kslt`. Spikes 1–5 run by hand from the Diagnostics tab. Manifest keys and SDK typings checked against installed `@forge/*` packages |
