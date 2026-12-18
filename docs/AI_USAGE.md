# AI usage

What was AI-assisted in this project and how it was checked. Updated at each milestone.

| Milestone | Tool | What it did | How it was checked |
|---|---|---|---|
| M0 | Claude Code | Scaffolded the §7.5 manifest (minus the cut Jira panel, the deployment/goal scopes and `followUpPrompt`), stub handlers, migrations v001–v007, and five throwaway diagnostic spikes in `src/diagnostics/`. Bisected the "Agent not allowed" lint error to `followUpPrompt` with nine small deploys | `npm test` (migration list and single-statement check), `npm run typecheck`, `forge lint`; deployed to development and installed in Confluence and Jira on `one-atlas-kslt`. Spikes run by hand from the Diagnostics tab by the developer; findings for M1 are in `docs/M1_NOTES.md`. Manifest keys and SDK typings checked against the installed `@forge/*` packages |
