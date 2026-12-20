# Click-through on the site

Development site: `one-atlas-kslt`. Note what you see at each step; a mismatch is a bug to report.

## M4: tripwires

The smoke test (Smart Export moved to Acme 4.3, footer comment within a minute) is being run separately. Still open
from M4: the duplicate Rovo tool, the batched comment, and the second-site install.

## M5: legal loop

**Before you start:** open the launch page's claims panel. If claims from earlier testing are already with legal,
use a fresh copy of the page (⋯ → Copy, publish, Check claims). Smart Export should be on Acme 4.2 and In Progress,
and Acme 4.3 unreleased.

1. **Send three claims to legal** from the panel: "Smart Export is available now on all plans.", "Acme Notes is SOC 2
   certified." and "Trusted by 500+ teams worldwide.".
   Expect: each card says "With legal: TD-…".
2. Open **Apps → Substantiate → Library**.
   Expect: "Waiting for legal" lists the three, each with its verdict, evidence, suggested wording, a link to the work
   item and to the page, and three buttons.
3. On the **"available now"** row, type a note and click **Approve suggested wording**.
   Expect: "Suggested wording approved. TD-… has the comment; the page is unchanged." The row leaves the queue. The
   library shows "Smart Export is coming in February 2027.", approved by you. In Jira the item has your comment with
   the note and is Done.
4. On the **SOC 2** row click **Approve as written**.
   Expect: "Approved. …"; a library row for "Acme Notes is SOC 2 certified." with status "Evidence changed" (its
   verdict is still Needs qualifier: approval does not override evidence).
5. On the **teams** row type a note and click **Reject**.
   Expect: "Rejected. …"; Jira has the comment; the item is **not** moved to Done.
6. Back on the launch page's panel.
   Expect:
   - "available now": "Legal approved the suggested wording on {today}: 'Smart Export is coming in February 2027.'
     Apply it to use the approved version.", with **Apply wording** as the main button.
   - SOC 2: "Approved by {you} on {today}", still Needs qualifier.
   - teams: "Legal rejected this wording".
7. Click **Apply wording** on "available now", then **Check again**.
   Expect: a full check (not instant). The new claim "Smart Export is coming in February 2027." shows **Supported**
   and "Approved by {you} on {today}". The page now has that sentence.
8. On the teams card click **Dismiss**, then under Resolved click **Restore**.
   Expect: it comes back as "Legal rejected this wording", not as a plain open claim.
9. **Activity** tab.
   Expect: rows for sent to legal (3), suggested wording approved, approved, rejected, wording changed.
10. **Library → Retire** on the SOC 2 row, and confirm.
    Expect: "Approval retired. 1 claim reopened."; the row says Retired; the SOC 2 card no longer says "Approved by"
    and offers **Send to legal** again. The work item has a "retired" comment.

**Optional, permission check:** with a second account that can open the ledger but cannot comment in TD, click any
decision. Expect: "Couldn't comment on TD-…. You may not have permission, so nothing was changed."

**Before filming:** Retire the remaining test approvals, otherwise the sample's claims show "Approved by".
