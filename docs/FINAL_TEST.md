# Final click-through

Development site `one-atlas-kslt`, about 35 minutes, in this order. Write down anything that differs from "Expect".
Keep a terminal open for the log checks: `forge logs -e development --since 15m`.

## Not yet verified on the site

| # | What | Step |
|---|---|---|
| 1 | Jira events reach the app (so far only the sweep and "Run tripwires now" are proven) | 2.3 |
| 2 | The wording and the mentions in a real footer comment | 2.3, 2.4 |
| 3 | The whole legal loop: approve, approve suggested, reject, apply, retire | 3 |
| 4 | The six actions, the agent's answers and the skill | 4 |
| 5 | "Check claims in text" is listed once in Rovo Studio | 4.6 |
| 6 | Page owners from the Teamwork Graph inside a real check | 2.2, 5 |
| 7 | Remove sample → Load sample, and the EU setting in Activity | 1 |
| 8 | Second site (M8): installation link, connecting Jira, the five-minute sweep without Jira, MCP from an outside client | After this list |

## 0. Before you start (1 min)

0.1 Apps → Substantiate → Settings.
   **Expect:** the page loads. **Record:** the newest version in `forge deploy list -e development`, and the time.

## 1. Reset the site (6 min)

1.1 **Settings:** set "AI checks per day" to **200**. Turn "Copy is aimed at EU consumers" **off**, Save, then **on**, Save.
   **Expect:** "Settings saved." each time. **Activity** lists "EU consumer copy: on → off" and "off → on", with your name.
   **Record:** both rows seen, yes or no.

1.2 **Settings → Remove sample**, and confirm.
   **Expect:** "Sample removed" with a count, every item "Deleted" or "Already gone". **At risk** no longer lists the old
   launch page. **Record:** the counts, and any "Could not delete" with its reason.

1.3 Clean up by hand what Remove sample doesn't cover, in this order:
   - Substantiate → **Library** → **Retire** anything still approved. First, because retiring adds a comment to its work item.
   - Substantiate → **Evidence** → Delete on **"ISO 27001 certificate"**.
   - Jira: delete the legal work item **TD-3**, and any other item labelled `substantiate-review`.
   - Confluence: delete the pages **"ISO Certification"** and **"SOC 2 certification"**, and any copies of the launch page.

   **Expect:** Evidence is empty. **Record:** anything left.

1.4 **Settings → Load sample launch** → project **TD**, space **MD** → Load.
   **Expect:** "Sample loaded", "11 items created, 0 already there." No warnings. (3 versions, 2 epics, 2 pages, 4 entries.)
   **Record:** the counts and warnings.

**From here, don't click Check claims on the original launch page.** The tripwire would comment on it too, and it should
stay clean for filming. Use the copy below.

## 2. Tripwires on a copy (9 min)

2.1 Open **"Acme Notes launch copy (sample)"** → ⋯ → **Copy** → name it **"Launch copy test"** → Publish.

2.2 On the copy, click **Check claims** and run the check.
   **Expect:** "AI check"; 3 not supported, 2 need attention, 2 supported; the byline says "Claims: 3 not supported".
   The log has `page owners from the graph <page id> 1`. If it says `0` or `page owners unknown`, the page's own owner was
   used instead: not a fault. **Record:** that log line.

2.3 In Jira, open the epic **Smart Export** and change **Fix versions** from Acme 4.2 to **Acme 4.3**. Note the time.
   Reload the copy every 20 seconds.
   **Expect:** a footer comment within about a minute. It mentions you, says "1 claim changed", and lists "'Smart Export is
   coming in {month}.': Supported → Contradicted by evidence". The panel shows the same.

   **Which route did it take?** Read the comment's first sentence:

   | It says "re-checked this page because …" | Route |
   |---|---|
   | "a linked Jira work item or release changed" | Jira event. **This is the one to hope for** |
   | "a scheduled check found that dates or evidence had moved on" | Five-minute sweep |
   | "someone ran the tripwires" | You clicked Run tripwires now |

   If it was the sweep, look in the log for `jira event avi:jira:updated:issue`. If the line is there, events arrive and
   the sweep simply got there first. If it isn't, events don't arrive.
   **Record:** seconds until the comment, its first sentence, and whether the `jira event` line is there.

2.4 Read the comment once more.
   **Expect:** no Jira key or release name in it. It ends with "Automated check, not legal advice." The mention is a real
   person's name. **Record:** who is mentioned.

2.5 Set **Fix versions** back to **Acme 4.2**. Wait a minute, then click **Re-verify** in the panel.
   **Expect:** the timing claim is Supported again. **No** second comment (one per page in six hours, and the change was
   undone). **Record:** the number of footer comments: 1.

## 3. Legal loop on the same copy (9 min)

3.1 Open the panel on the copy and click **Send to legal** on these three:
   "Smart Export is available now on all plans.", "Acme Notes is SOC 2 certified." and "Trusted by 500+ teams worldwide."
   **Expect:** each card says "With legal: TD-…". **Record:** the three keys.

3.2 Apps → Substantiate → **Library**.
   **Expect:** "Waiting for legal" lists the three, each with its result, evidence, suggested wording, links to the work
   item and page, and three buttons.

3.3 On **"available now"**, type a note and click **Approve suggested wording**.
   **Expect:** "Suggested wording approved. TD-… has the comment; the page is unchanged." The row leaves the queue. The
   library lists "Smart Export is coming in {month} {year}.", approved by you. In Jira the item has your comment with the
   note, and is Done. **Record:** whether it moved to Done.

3.4 On **SOC 2**, click **Approve as written**.
   **Expect:** "Approved. …". The library row says "Evidence changed" straight away: the claim still needs a qualifier, and
   approval doesn't override evidence.

3.5 On **teams**, type a note and click **Reject**.
   **Expect:** "Rejected. …". Jira has the comment, and the item is **not** Done.

3.6 Go back to the copy's panel.
   **Expect:**
   - "available now": "Legal approved the suggested wording on {today}: … Apply it to use the approved version." with **Apply
     wording** as the main button.
   - SOC 2: "Approved by {you} on {today}", still Needs qualifier.
   - teams: "Legal rejected this wording".

3.7 Click **Apply wording** on "available now", then **Check again**.
   **Expect:** a full check, not an instant one. The page now says "Smart Export is coming in {month} {year}.", and that
   claim is **Supported** and "Approved by {you}". **Record:** both, yes or no.

3.8 On the teams card click **Dismiss**, then **Restore** under Resolved.
   **Expect:** it comes back as "Legal rejected this wording".

3.9 **Library → Retire** on the SOC 2 row, and confirm. Leave the Smart Export approval: step 4.4 uses it.
   **Expect:** "Approval retired. 1 claim reopened." The SOC 2 card offers **Send to legal** again.

3.10 **Activity.**
   **Expect:** sent to legal (3), suggested wording approved, approved, rejected, wording changed, approval retired.
   **Record:** anything missing.

## 4. Rovo (9 min)

4.1 In Jira, set Smart Export's **Fix versions** to **Acme 4.3** again and wait a minute. This gives step 4.5 something to
   report. **Expect:** no new footer comment yet (six-hour limit). **Record:** the log line
   `tripwire refs claims=… changed=… comments=0`. A `refs` line means the Jira event arrived.

4.2 Open the copy, open Rovo chat, choose **Claims Counsel**, and click **"Check the claims on this page"**.
   **Expect:** it calls "Get page claims" and gives the same results as the panel, in the exact words ("Contradicted by
   evidence", not "false"), with dates and links, and one next step. **Record:** whether the results match, and any word
   that shouldn't be there (false, illegal, compliant, safe to publish).

4.3 Start a new chat and click **"Can we say "available now" for Smart Export?"**
   **Expect:** it calls "Check claims in text" and says Contradicted by evidence: Acme 4.3 isn't released. It offers "Smart
   Export is coming in {month} {year}." **Record:** how many seconds it took (the limit is 25), and the answer.

4.4 New chat: **"Which approved claims can I use in the launch post?"**
   **Expect:** it calls "List approved claims" and gives the one approved Smart Export sentence, marked "Evidence changed"
   because the release has moved. It doesn't offer the retired SOC 2 wording. **Record:** the status it gives.

4.5 New chat: **"Which claims changed after the last release slip?"**
   **Expect:** it calls "Claims at risk" and leads with the Smart Export timing claims: Supported before, Contradicted by
   evidence now, because a linked Jira work item or release changed. **Record:** whether it gives the previous result.

4.6 Rovo Studio → Create agent → **Tools** → search **Substantiate**.
   **Expect:** five tools, each **once**: Check claims in text, Get page claims, Find evidence, List approved claims, Claims
   at risk. **Not** Send claim to legal. **Record:** the count of "Check claims in text". If it is 2, also the label under
   each one (app name, "(development)", Jira or Confluence).

4.7 Add **Check claims in text** to the test agent and send: `Check: Trusted by 500+ teams. Acme Notes is SOC 2 certified.`
   **Expect:** Contradicted by evidence (412 teams) and Needs qualifier. **Record:** the results. Discard the agent.

4.8 In Jira, open any work item, open Rovo chat → Claims Counsel, and ask: `Can we say Audit Log is now live?`
   **Expect:** Supported, with Acme 4.1. A "No evidence found" here would mean Jira has its own empty database again.
   **Record:** the result.

## 5. Owners (2 min)

5.1 Apps → Substantiate → **At risk**.
   **Expect:** the Owner column shows your name on the copy's rows, not "Unknown". **Record:** what it shows.

5.2 Optional: change the copy's owner (page ⋯ → Change owner) to someone else, edit and publish the page, then Check again.
   **Expect:** the Owner column changes. Owners are read when a page is checked, not in between.

## 6. Leave the site ready to film (2 min)

6.1 Jira: Smart Export's **Fix versions** back to **Acme 4.2**.
6.2 Library → **Retire** the Smart Export approval.
6.3 Delete the page **"Launch copy test"** and the three legal work items.
6.4 **Expect:** At risk and Library are empty, and the original launch page has no comments and says "Check claims".
   **Record:** done. (Activity keeps its settings and evidence rows; there is no way to clear them.)

## After this list (M8, needs your go-ahead)

- [ ] Production deploy, then Developer console → Distribution → Sharing → copy the link into `docs/JUDGES.md`.
- [ ] Second site: install through the link. **Record:** whether the installer offers Jira. If not, the exact clicks in
  Atlassian Administration to connect it, and correct step 1.3 of `docs/JUDGES.md`.
- [ ] Before connecting Jira there: do the ledger tabs open, and does the sweep run without errors? **Record** the log.
- [ ] Follow `docs/JUDGES.md` from start to finish on that site, as written.
- [ ] MCP: turn the tools on, connect a client, check a draft. **Record:** the admin path, and the tool names the client shows.
