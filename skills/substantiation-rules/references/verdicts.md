# How verdicts are decided

Fixed rules decide each verdict by comparing the claim with evidence on file. A language model only finds the claims in
the text. These are Substantiate's own rules (project brief, section 9, 13 December 2026), simplified for flagging. Not
legal advice.

**Supported** means "matches the evidence on file", not "cleared". **No evidence found** means nothing on file, which is
not the same as untrue.

## Availability ("available now", "now live")

- Supported: the linked release has shipped, or the linked work item is done and has no release.
- Contradicted: the release isn't out yet, or the work item isn't done. Suggested wording gives the planned month.
- Needs qualifier: the claim says "everyone" or "all plans" but a register note limits the scope.
- Evidence that helps: a Jira epic or work item with the feature's name and a fix version.

## Timing ("coming in February", "by Q1")

- Supported: the release date falls in or before the promised period.
- Contradicted: the release is planned for after the period, or the period has passed without a release.
- Stale: it already shipped (say it is available), or its planned date has passed without a release.
- Evidence that helps: a release date on the Jira version.

## Performance ("2× faster", "tests show")

- Supported: a recent benchmark on the current major version measured at least what the copy says.
- Contradicted: the copy claims more than the benchmark measured.
- Stale: the benchmark is older than the site's limit (12 months unless changed) or ran on an older major version.
- Needs qualifier: "fastest", "#1" and similar, or "tests show" with no link to the method.
- Evidence that helps: a benchmark entry with the value, version tested, date and a link to the method.

## Security standards ("SOC 2", "ISO 27001")

- Supported: a report or certificate for that standard is on file and has not passed its valid-until date.
- Stale: the latest one has passed its valid-until date.
- Needs qualifier: "SOC 2 certified". See `security-wording.md`.
- Evidence that helps: a certificate entry with the standard and a valid-until date.

## Customer numbers and ratings ("trusted by 500+ teams", "4.8 out of 5")

- Supported: a recent count is at least what the copy says.
- Contradicted: the count on file is lower. Suggested wording rounds the real count down.
- Stale: the count is older than the site's limit (90 days unless changed).
- Teams, organisations and people are never compared with each other.
- Evidence that helps: a count entry with the number, the unit and the date it was measured.

## Environmental ("carbon neutral", "eco-friendly", "net zero by 2030")

- Restricted wording (EU): neutrality claims with nothing on file showing they aren't based on offsetting, and generic
  green words without recognised excellent performance. Only for copy aimed at EU consumers.
- Needs qualifier: the same wording for US or business copy, or with the specific proof on file.
- Future targets: need a plan and independent verification on file.
- See `eu-empco.md`.
