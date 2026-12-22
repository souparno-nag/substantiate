# Privacy

Substantiate is a Forge app that runs entirely on Atlassian's platform.

- **No external egress.** The app declares no outside network access (no `permissions.external` in `manifest.yml`). Nothing
  is sent to servers outside Atlassian.
- **When text is sent to the model.** Page text goes to the Atlassian-hosted Forge LLM only when someone clicks **Check
  claims** on a page, or calls a Substantiate action from Rovo or an MCP client. Nothing is sent automatically:
  tripwires, re-verify and the scheduled checks use stored results and make no model call.
- **Where data is stored.** Everything the app stores stays in Forge SQL on Atlassian. That covers the claims found and
  their sentences, results and evidence, the evidence register, approvals, the activity log and settings. The page text
  saved for a check is deleted when the check finishes. Text sent by an action is not stored.
- **Account ids.** The app stores Atlassian account ids, not names or email addresses. It uses them to show who did what,
  and to mention a page's owners in a comment. Names are looked up by Atlassian when they are shown.
- **Logs** hold ids and counts, never page text.
- **Who sees what.** Reads run with the user's own permissions wherever someone is looking. Pages and Jira evidence a person
  can't view stay hidden from them in the panel, the ledger, the agent and the tools.

Questions or requests: open an issue at https://github.com/souparno-nag/substantiate/issues.
