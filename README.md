# Substantiate

**When marketing gets ahead of engineering, Substantiate catches it.**

Substantiate is a Forge app for marketing and legal teams. It finds the factual claims in your Confluence copy
("available now", "2× faster", "SOC 2 certified", "trusted by 500+ teams", "carbon neutral") and checks each one against
evidence your company already has: releases in Jira, and the certificates, benchmarks and counts in its evidence register.

1. **AI finds claims; fixed rules decide.** A language model spots the claims. Published rules ([docs/RULES.md](docs/RULES.md))
   compare each one with the evidence and give one of six results, always with the evidence and its date.
2. **Evidence has tripwires.** When a release slips in Jira, every page that relies on it is re-checked within seconds
   and the page's owner is told. A five-minute sweep also catches expiries and anything Jira didn't report.
3. **Legal only sees what's new or risky.** Approved wording goes into a library, tied to its evidence. Approval never
   overrides evidence: if the evidence changes, the claim is flagged again.

> **Not legal advice.** Substantiate is an automated check against evidence on file. "Supported" means "matches the evidence
> on file", not "cleared". Legal makes the call.

Built for Codegeist 2026, category Apps for Business Teams.

## Screenshots

<!-- TODO before submitting: add the images and remove this comment.
![Seven checked claims on the sample launch page](docs/images/panel.png)
![A footer comment after a release moved](docs/images/tripwire.png)
![The claims ledger: Library with a claim waiting for legal](docs/images/ledger.png)
![Claims Counsel answering in Rovo chat](docs/images/claims-counsel.png)
-->

*Coming with the submission: the claims panel, a tripwire comment, the ledger and Claims Counsel.*

## Try it

Install link, sample data and a 15-minute walkthrough: **[docs/JUDGES.md](docs/JUDGES.md)**.

1. [**Install Substantiate**](https://developer.atlassian.com/console/install/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c?signature=AYABeHaieCElxsCYWxbntnWLpy4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBA6hTAYU5coIP0SeZtBdmtgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE9by7QFoYYCUwFL2AIBEIA78AmzTKrT6SIrPOFASwI3YGIl2HRF7tHUb%2BpoVWLOJXDAhw%2FjSpaiBn%2F5TttzNbo%2BknyKm1EH6D%2BJYnAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF%2FzNh4l902j9EvVU%2FHSt%2BtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjgB3HJ5iwC4g9IO6AgEQgDv9YC7VnQpjzj9z9EojMxVWbIRGG0rcw1w4rLbikICsmYIxz56CkLuQkNQeETFC1eHMEcVPK3me8wP9ZwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZwyCrO%2FnTRVesS9GOKne20AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzY7qn%2FlzDIwuC%2FGH8CARCAO66LhDYNcbbBLkTr6XrRjI47t4zfrhYC9J6pNswoG4a7iOi7rGTawU9T%2BkoXZacst2j2xBguymil%2FLjVAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF6bnuQqd%2FrC6xsxOPWxsDD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLTLCo6cM%2FUzUpA0rVLzK0SaaXAsuKoZza%2Bfk3P3ib9a%2FxfJt3yAO29lt%2FrHZIEmQwxckoRWCewn299EfOfsBdy2%2B8%3D&product=confluence&product=jira) into Confluence, then connect Jira.
2. Apps → Substantiate → Settings → **Load sample launch**.
3. Open "Acme Notes launch copy (sample)" and click **Check claims**.

## Use it from Rovo and other AI tools

- **Claims Counsel**, a Rovo agent, checks a page or pasted copy, lists approved wording and sends claims to legal.
- **Your own Rovo Studio agents** can use five read-only tools.
- **Outside MCP clients** can use the same tools once an admin allows it. The open-source skill
  [integrations/mcp-skill/SKILL.md](integrations/mcp-skill/SKILL.md) teaches an AI writer to check copy before finishing it.

## Where the platform is used

| Feature | Where |
|---|---|
| Confluence byline item and global page (UI Kit) | `src/frontend/byline.tsx`, `src/frontend/ledger.tsx` |
| Rovo agent, skill and six actions | `manifest.yml`, `agent/prompt.txt`, `skills/`, `src/actions/` |
| `rovo:mcp` with five tools, and an open-source skill | `manifest.yml`, `integrations/mcp-skill/SKILL.md` |
| Teamwork Graph: page owners | `src/atlassian/twg.ts` |
| Forge LLMs with a forced tool call | `src/atlassian/llm.ts`, `src/engine/extract.ts` |
| Forge SQL, with an index from evidence to claims | `src/data/bindings.ts`, `src/data/migrations.ts` |
| Jira events, scheduled triggers and queues | `src/jobs/` |
| One installation across Confluence and Jira | `app.compatibility` in `manifest.yml` |
| No egress: nothing leaves Atlassian | no `permissions.external` in `manifest.yml` |

## How it works

```
Check claims → read the page → find claims (LLM + patterns) → match evidence → apply the rules → cards
                                                                  ↑
Jira change (or the five-minute sweep) → which claims use this evidence? → re-check → footer comment
```

The page panel, the Rovo actions and the MCP tools share one engine, `src/engine/`. It is plain TypeScript: no network, no
clock and no Forge imports. If the model is unavailable or the daily limit is reached, pattern matching still finds the
common claims.

## Limitations

- Six kinds of claim: availability, release timing, performance, security standards, customer numbers and ratings, and
  environmental. Anything else is ignored.
- A project's "current version" is its highest released Jira version.
- Regions are one setting for the whole site (EU and US by default, aimed at EU consumers).
- The rules are simplified summaries of public sources, for flagging, not for legal conclusions.
- Pages over 20,000 characters are checked up to that point, and the panel says so.
- **Settings and the evidence register are open to everyone who can open the app.** Changes are logged under Activity.
- English text in Confluence pages only: no images, PDFs or websites.
- A release that is deleted, merged or archived sends no event; the five-minute sweep picks it up.

## Develop

Needs Node.js and the [Forge CLI](https://developer.atlassian.com/platform/forge/set-up-forge/).

```
npm install
npm test             # engine, rules, flows and actions, with no network
npm run typecheck
forge lint
forge register       # once, to create your own app id
forge deploy
forge install        # Confluence first, then run it again for Jira
```

More: [privacy](docs/PRIVACY.md) · [how the rules work](docs/RULES.md) · [how AI was used to build this](docs/AI_USAGE.md) ·
[project brief](docs/PROJECT_BRIEF.md)

## Licence

[MIT](LICENSE). "Acme Notes" and everything about it is fictional.
