# Substantiate: instructions for the coding agent

Substantiate is a Forge app for Codegeist 2026. It checks factual claims in marketing copy on Confluence pages against evidence in Jira and Confluence. The LLM finds claims; deterministic rules decide verdicts.

The full spec is `docs/PROJECT_BRIEF.md`. It wins over your own ideas about what would be better. The one exception is the scope cuts below: where they remove something from §7.5 or §11, leave it out.

## Every session

Read docs/PROJECT_BRIEF.md §6, §7, §8, §9, §10, §13 and §15. Work only on the milestone I name (§4, §17, §19). Before writing code, list the files you will create or change and the tests that will prove the milestone. Never weaken a test or change §9 or §20 expectations. Stop and ask if the brief is ambiguous.

## Scope cuts already made (§17)

- Skip N1–N5.
- Teamwork Graph: page owners only. No deployments or goals queries.
- No Jira legal panel (`jira:issueContext`). Leave it out of the manifest. "Send to legal" still creates the Jira work item; approval happens in the ledger.

## Target site

Dev site: `one-atlas-kslt` (https://one-atlas-kslt.atlassian.net). Install with `forge install --demo-site`.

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

**Git and workflow rules**
- No commit may ever mention Claude, in the message or as a contributor. No `Co-Authored-By` lines naming Claude.
- Commit after every meaningful change, no matter how small.
- When I give a milestone prompt, first break it into sub-tasks, then work through them.
