# M7 notes (Teamwork Graph, page owners only)

- `startCheck` asks `confluencePageOwners` as the user and stores up to five account ids in `checks.owner_ids`.
- An error (also one inside a 200 answer), an empty list, an unexpected shape or a wait over four seconds all mean
  "unknown". The page's own `ownerId` is used then, and the check goes ahead. Nothing new is shown to the person.
- The tripwire's footer comment mentions every stored owner, and the At risk tab lists them all.
- Owners are read when a page is checked. "Check again" on an unchanged page within 24 hours doesn't read them again.
- The log has `page owners from the graph <page id> <count>` or `page owners unknown <page id>`: ids and counts only.

Site check: `docs/FINAL_TEST.md` 2.2 and 5.
