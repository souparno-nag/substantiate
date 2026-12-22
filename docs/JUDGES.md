# Testing Substantiate

Allow about 15 minutes. You need a site with Confluence, Jira and Rovo where you are an admin (the Codegeist demo site
works), and a **company-managed Jira software project** you administer.

Substantiate is an automated check against evidence on file. It is not legal advice.

## 1. Install

1. Open the [**installation link**](https://developer.atlassian.com/console/install/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c?signature=AYABeHaieCElxsCYWxbntnWLpy4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBA6hTAYU5coIP0SeZtBdmtgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE9by7QFoYYCUwFL2AIBEIA78AmzTKrT6SIrPOFASwI3YGIl2HRF7tHUb%2BpoVWLOJXDAhw%2FjSpaiBn%2F5TttzNbo%2BknyKm1EH6D%2BJYnAAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgF%2FzNh4l902j9EvVU%2FHSt%2BtAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMjgB3HJ5iwC4g9IO6AgEQgDv9YC7VnQpjzj9z9EojMxVWbIRGG0rcw1w4rLbikICsmYIxz56CkLuQkNQeETFC1eHMEcVPK3me8wP9ZwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAZwyCrO%2FnTRVesS9GOKne20AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzY7qn%2FlzDIwuC%2FGH8CARCAO66LhDYNcbbBLkTr6XrRjI47t4zfrhYC9J6pNswoG4a7iOi7rGTawU9T%2BkoXZacst2j2xBguymil%2FLjVAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF6bnuQqd%2FrC6xsxOPWxsDD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLTLCo6cM%2FUzUpA0rVLzK0SaaXAsuKoZza%2Bfk3P3ib9a%2FxfJt3yAO29lt%2FrHZIEmQwxckoRWCewn299EfOfsBdy2%2B8%3D&product=confluence&product=jira).
2. Choose your site. The dialog says "This app will be installed on Confluence".
3. Under "Select any additional Atlassian apps that you would like to connect this app to", **tick Jira**.
4. Approve the permissions ([what each one is for](#permissions)). You see "Installation successful" for Confluence and
   for Jira.

If you skipped the Jira checkbox: [Atlassian Administration](https://admin.atlassian.com) → Apps → your site →
Substantiate, and connect Jira there.

**Why connect Jira:** the app has one installation and one database, and Confluence is its home. Connecting Jira to that
same installation lets the sample create releases and epics, lets the app read release evidence, and lets the Rovo agent
answer from inside Jira.

With Jira connected, a change to a release or work item re-checks the claims that depend on it within seconds. A sweep
every five minutes is the fallback, and **Run tripwires now** re-checks everything at once. The sample needs Jira, so
connect it before step 2.

## 2. Load the sample

Confluence → Apps → **Substantiate** → **Settings** → Load sample launch → choose the project and a space → **Load sample
launch**.

It creates a fictional product, "Acme Notes": three versions and two epics in Jira, an evidence page, a launch page and
four evidence entries. Only company-managed software projects are offered, because the sample needs versions and epics. If
none is listed: Jira → Projects → Create project → Software development → a company-managed Scrum or Kanban template.

**Remove sample** in the same place deletes what it created, and nothing else.

## 3. Check the launch page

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

## 4. Trip a tripwire

1. In Jira, open the epic **Smart Export** and change **Fix versions** from Acme 4.2 to **Acme 4.3**.
2. Within seconds the launch page is re-checked: "Smart Export is coming in {month}" becomes **Contradicted by
   evidence**, and a footer comment mentions the page's owner and says it re-checked "because a linked Jira work item or
   release changed". If nothing has happened after a minute, the five-minute sweep catches it, or use Apps →
   Substantiate → **At risk** → **Run tripwires now**.

A page gets at most one such comment in six hours; later changes are saved up for the next one.

## 5. Send a claim to legal

1. On the "SOC 2 certified" card, click **Send to legal**. This creates a Jira work item carrying the evidence.
2. Substantiate → **Library** → **Waiting for legal** → **Approve suggested wording**.
3. The approved wording is in the library, your decision is a comment on the work item, and the card on the page now offers
   the approved version.

Approval never overrides evidence: if the evidence changes later, an approved claim is flagged again.

## 6. Ask Claims Counsel

1. Open Rovo chat and choose the agent **Claims Counsel**.
2. Send: `Check: Audit Log is now live for every workspace.` Expect **Supported**, with the Acme 4.1 release.
3. With the launch page open, try the starters, for example "Check the claims on this page".

In Rovo Studio, your own agents can use the same five read-only tools: create an agent → Tools → Substantiate.

## 7. Outside AI tools through MCP (optional)

Outside clients are off until an admin allows them.

1. Atlassian Administration → Apps → Sites → your site → **Connected apps** → Substantiate → **Tools** → turn on the tools.
2. In an MCP client, add the remote server `https://mcp.atlassian.com/forge/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c`, sign in
   and choose your site. In Claude Code:

   ```
   claude mcp add --transport http substantiate https://mcp.atlassian.com/forge/ca69aca9-9c48-4a7f-9a0f-8de1c1b2e14c
   ```

3. Ask it to check a draft: "Check this post with Substantiate: Smart Export is available now, trusted by 500+ teams."

[`integrations/mcp-skill/SKILL.md`](../integrations/mcp-skill/SKILL.md) teaches an outside agent to do this before it
finishes any marketing copy.

## 8. Your own copy

Paste copy into any page and click Check claims. Add evidence in Substantiate → Evidence. Feature claims match Jira work
items by name.

## Good to know

- **Limits:** 200 AI checks per site per day. Atlassian also caps this app's total AI use per hour, across every site that
  has it installed. Past either limit a basic check runs, which finds claims by pattern only, and the panel says so.
- Pages are checked up to 20,000 characters, and text from Rovo or MCP up to 3,000.
- **Privacy:** nothing leaves Atlassian. Page text goes to the model Atlassian hosts only when someone clicks Check claims or
  calls the text check. Logs hold ids and counts, never page text.
- **Evidence you can't see** in Jira stays hidden from you in the panel, the agent and the tools.
- Settings and evidence can be changed by anyone who can open the app. Changes are listed under Activity.

## Permissions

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

## If something goes wrong

| You see | Do this |
|---|---|
| "Creating versions needs the Administer project permission" | Choose a project you administer, or create Acme 4.1 (released), 4.2 and 4.3 by hand and load again; existing versions are reused |
| No projects in the list | Create a company-managed software project (step 2) |
| "Basic check" in the panel | An AI limit was reached. Results still work, but unusual wording may be missed |
| No footer comment after a minute | Wait for the five-minute sweep, or click Run tripwires now. If the page had a comment in the last six hours, the next one waits; the panel is up to date either way |
