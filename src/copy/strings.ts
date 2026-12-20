// All user-facing strings live here (diagnostics labels from M0, engine copy from M1).

/** "1 claim", "7 claims". */
const plural = (n: string | number, one: string): string => `${n} ${Number(n) === 1 ? one : `${one}s`}`;

export const diag = {
  tab: 'Diagnostics',
  notAllowed: 'Diagnostics are disabled in production.',
  spike1: 'Spike 1: inline comment',
  spike2: 'Spike 2: chat() with report_claims',
  spike3: 'Spike 3: SQL migrations',
  spike4: 'Spike 4: Teamwork Graph',
  spike5: 'Spike 5: MCP action (see Rovo Studio)',
  pageId: 'Page id',
  anchorText: 'Anchor text (must appear in the page)',
  commentBody: 'Comment text',
  sampleParagraph: 'Sample paragraph',
  run: 'Run',
  migrationStatus: 'Migration status',
  runMigrations: 'Run migrations',
  events: 'Events by kind',
  insertSelect: 'Insert and select a row',
  echo: 'Run echo query',
  owners: 'Run page owners query',
};
export const sampleParagraph =
  'Smart Export is available now on all plans. Trusted by 500+ teams, it runs 2x faster than before and is SOC 2 certified.';

// ---------------------------------------------------------------------------
// Engine copy (brief 9.2, 9.4, 11.8). Positional string/number arguments only, so
// the banned-word property test can call every template with random values.
// ---------------------------------------------------------------------------
export const verdictLabels = {
  supported: 'Supported',
  needs_qualifier: 'Needs qualifier',
  stale: 'Stale evidence',
  contradicted: 'Contradicted by evidence',
  no_evidence: 'No evidence found',
  restricted: 'Restricted wording (EU)',
} as const;

export const verdictMeanings = {
  supported: 'Matches the evidence on file',
  needs_qualifier: 'True only with a qualifier or a wording change',
  stale: 'Evidence exists but is too old or out of date',
  contradicted: 'The evidence on file says otherwise',
  no_evidence: 'Nothing on file supports this yet',
  restricted: "This wording isn't allowed for EU consumers without specific proof",
} as const;

export const groupLabels = {
  ok: 'Supported',
  attention: 'Need attention',
  not_supported: 'Not supported',
} as const;

export const claimTypeLabels = {
  availability: 'Availability',
  timing: 'Timing',
  performance: 'Performance',
  security: 'Security',
  social_proof: 'Social proof',
  environmental: 'Environmental',
} as const;

export const reasons = {
  availability: {
    none: (subject: string) => `No Jira work item or release found for ${subject}. Link one in Change evidence.`,
    shipped: (version: string, date: string) => `Release ${version} shipped on ${date}.`,
    shippedNoDate: (version: string) => `Release ${version} is marked as released.`,
    scopeLimited: (scope: string, evidence: string) => `Available on ${scope} only, per ${evidence}.`,
    notReleased: (version: string) => `Release ${version} isn't released yet.`,
    notReleasedPlanned: (version: string, date: string) => `Release ${version} isn't released yet; it's planned for ${date}.`,
    doneNoVersion: (key: string, date: string) => `${key} is Done (resolved ${date}). No release version is linked.`,
    doneNoVersionNoDate: (key: string) => `${key} is Done. No release version is linked.`,
    notDone: (key: string, status: string) => `${key} is ${status}.`,
  },
  timing: {
    noPeriod: () => "Couldn't read a date or period.",
    noRelease: (subject: string) => `No release with a date found for ${subject}.`,
    alreadyReleased: (date: string) => `Already released on ${date}; say it's available now.`,
    periodPassed: (period: string) => `The promised period (${period}) has passed.`,
    afterPeriod: (version: string, date: string, period: string) => `Release ${version} is planned for ${date}, after ${period}.`,
    overdue: (version: string, date: string) => `Release ${version} was due ${date} and isn't released.`,
    within: (version: string, date: string, period: string) => `Release ${version} is planned for ${date}, within ${period}.`,
  },
  performance: {
    none: (subject: string) => `No benchmark on file for ${subject}. Objective performance claims need test data.`,
    superlative: () =>
      'Objective superlatives need comparative test data against named alternatives; legal decides whether vague praise is puffery.',
    higher: (measured: string, claimed: string) => `The benchmark measured ${measured}; the copy says ${claimed}.`,
    old: (months: number, max: number) => `The benchmark is ${months} months old (your limit is ${max}).`,
    oldVersion: (tested: string, current: string) => `The benchmark ran on v${tested}; the current release is ${current}.`,
    needsMethod: () => "'Tests show' needs the test method on file.",
    supported: (tested: string, when: string, measured: string) => `Benchmark on v${tested} (${when}) measured ${measured}.`,
  },
  security: {
    none: (standard: string) => `No ${standard} report or certificate on file.`,
    expired: (title: string, date: string) => `${title} expired on ${date}.`,
    attestation: (title: string, date: string) =>
      `SOC 2 is an audit report (attestation), not a certification. Your ${title} is valid until ${date}.`,
    attestationNoDate: (title: string) =>
      `SOC 2 is an audit report (attestation), not a certification. Your ${title} is on file.`,
    valid: (title: string, date: string) => `${title} is valid until ${date}.`,
    validNoDate: (title: string) => `${title} is on file.`,
    expiresIn: (days: number) => `Expires in ${days} days.`,
  },
  socialProof: {
    none: (unit: string) => `No ${unit} count on file.`,
    higher: (value: string, unit: string, date: string) => `Your register says ${value} ${unit} as of ${date}.`,
    old: (days: number, max: number) => `This count is ${days} days old (your limit is ${max}).`,
    supported: (value: string, unit: string, date: string) => `Your register says ${value} ${unit} as of ${date}.`,
  },
  environmental: {
    neutralityBanned: () =>
      "Since 27 Sep 2026, EU rules ban product claims of carbon or climate neutrality based on offsetting. Nothing on file shows this one isn't.",
    neutralityDocumented: () => 'Say exactly what is neutral, how, and since when, and keep the evidence linked.',
    genericRestricted: () => 'Generic green wording needs recognised excellent environmental performance in the EU since 27 Sep 2026.',
    genericSpecific: (title: string) => `Replace the generic word with the specific certified attribute (${title}).`,
    broad: () => 'Broad environmental claims are hard to substantiate; name a specific, measurable benefit.',
    futureNone: () => 'No plan with independent verification found for this future claim.',
    futureSupported: (title: string) => `Plan and independent verification on file: ${title}`,
    futurePlanOnly: () => "Future claims need an independent expert's verification of the plan.",
    suggestion: (fact: string) => `Consider a specific, verified fact instead: '${fact}'.`,
  },
} as const;

export const rewrites = {
  comingIn: (subject: string, monthYear: string) => `${subject} is coming in ${monthYear}.`,
  comingSoon: (subject: string) => `${subject} is coming soon.`,
  availableNow: (subject: string) => `${subject} is available now.`,
  benchmark: (monthYear: string, tested: string, subject: string, measured: string, baseline: string) =>
    `In our ${monthYear} benchmark on v${tested}, ${subject} ran ${measured} faster${baseline ? ` ${baseline}` : ''}.`,
  soc2Report: (company: string, type: string) => `${company} has a SOC 2 ${type ? `${type} ` : ''}report from an independent auditor.`,
  rating: (value: string, source: string, monthYear: string) => `Rated ${value} out of 5 (${source}, ${monthYear})`,
} as const;

export const evidenceCopy = {
  jiraVersionReleased: (date: string) => `Released ${date}`,
  jiraVersionReleasedNoDate: () => 'Released',
  jiraVersionPlanned: (date: string) => `Not released; planned ${date}`,
  jiraVersionUndated: () => 'Not released; no release date',
  jiraItem: (status: string) => `Status: ${status}`,
  registerCertificate: (date: string) => `Valid until ${date}`,
  registerCertificateNoDate: () => 'On file',
  registerMetric: (value: string, unit: string) => `${value} ${unit}`,
  registerBenchmark: (measured: string, tested: string) => `${measured} on v${tested}`,
  registerBenchmarkNoVersion: (measured: string) => measured,
  registerNote: (text: string) => text,
  library: (who: string, date: string) => `Approved by ${who} on ${date}`,
  libraryNoWho: () => 'Approved wording',
} as const;

export const extractionCopy = {
  basicNotice: "Basic check: AI extraction wasn't available, so only pattern-matched claims were checked.",
  truncatedNotice: (max: number) => `Only the first ${max} characters of this page were checked.`,
} as const;

// ---------------------------------------------------------------------------
// Sample loader ("Acme Notes", fictional; brief 20) and its card in the ledger
// ---------------------------------------------------------------------------
export const sampleCopy = {
  cardTitle: 'Load sample launch',
  cardIntro:
    'Creates a fictional "Acme Notes" launch: three versions and two epics in a Jira project you pick, an evidence page and a launch copy page in a space you pick, and four evidence register entries. Nothing here is real.',
  projectLabel: 'Jira project',
  spaceLabel: 'Confluence space',
  projectPlaceholder: 'Choose a project',
  spacePlaceholder: 'Choose a space',
  load: 'Load sample launch',
  loading: 'Loading the sample. This takes a few seconds.',
  loadingTargets: 'Loading your projects and spaces…',
  noProjects:
    'No company-managed Jira Software projects found. The sample needs versions and epics, which Jira Product Discovery and team-managed projects don\'t have. Create one: Jira → Projects → Create project → Software development → choose a company-managed template (Scrum or Kanban), then reload this page.',
  skippedProjects: (names: string) => `Not offered (not a company-managed software project): ${names}.`,
  removeSample: 'Remove sample',
  removing: 'Removing the sample…',
  removeConfirm: (versions: number, epics: number, pages: number, rows: number, project: string) =>
    `This deletes ${epics} work items and ${versions} versions in ${project}, ${pages} Confluence pages (moved to the trash) and ${rows} register entries that the sample loader created. Anything that already existed is left alone.`,
  removeConfirmButton: 'Yes, remove the sample',
  removeCancel: 'Cancel',
  nothingToRemove: 'No sample is recorded, so there is nothing to remove.',
  removedTitle: 'Sample removed',
  removedNothing: 'Nothing was recorded for this site.',
  removedTag: 'Deleted',
  goneTag: 'Already gone',
  failedTag: 'Could not delete',
  failedWhy: (why: string | number) => `Reason: ${why}`,
  failedJiraSays: (message: string | number) => `Jira says: ${message}`,
  removeFailedNote: 'Some items could not be deleted, so the sample record was kept. Fix the cause (permissions are the usual one) and click Remove sample again.',
  noSpaces: 'No Confluence spaces found. Create a space first.',
  doneTitle: 'Sample loaded',
  doneSummary: (created: string | number, reused: string | number) => `${plural(created, 'item')} created, ${reused} already there.`,
  removedSummary: (deleted: string | number, gone: string | number) => `${plural(deleted, 'item')} deleted, ${gone} already gone.`,
  loadFailedBody: 'Reload the page and try again.',
  createdTag: 'Created',
  reusedTag: 'Already existed',
  openLaunchPage: 'Open "Acme Notes launch copy (sample)" and click Check claims',
  errorTitle: "The sample couldn't be loaded",
  needAdmin: 'Creating versions needs the Administer project permission in that project. Pick a project you administer, or ask a project admin.',
  fixVersionWarning: (issue: string) => `${issue} could not be given its fix version automatically. Set Fix versions by hand so the sample matches the checks.`,
  transitionWarning: (issue: string, wanted: string) => `${issue} could not be moved to a ${wanted} status. Move it by hand.`,
  reusedVersionWarning: (name: string, state: string) => `Version ${name} already existed (${state}), so it was reused as it is.`,
  reusedIssueWarning: (key: string) => `${key} already existed, so it was reused as it is.`,
  launchTitle: 'Acme Notes launch copy (sample)',
  evidenceTitle: 'Acme evidence (sample)',
  kind: { version: 'Jira version', epic: 'Jira work item', page: 'Confluence page', register: 'Evidence register' },
  statusInProgress: 'an In Progress-category',
  statusDone: 'a Done-category',
  introLine: 'Draft announcement for the Acme Notes launch.',
  claims: {
    availability: 'Smart Export is available now on all plans.',
    timing: (month: string) => `Smart Export is coming in ${month}.`,
    performance: 'Exports run 2× faster than before.',
    audit: 'Audit Log is now live for every workspace.',
    security: 'Acme Notes is SOC 2 certified.',
    social: 'Trusted by 500+ teams worldwide.',
    environmental: 'Built on our carbon-neutral cloud.',
  },
  evidencePage: {
    benchmarkHeading: 'Export speed benchmark',
    benchmarkMethod: 'Method: Acme Notes v3.8 compared with v3.6. Each run exported 10,000 notes; the result is the median of 5 runs.',
    benchmarkResult: (value: string, month: string) => `Result: exports ran ${value} faster on v3.8 than on v3.6 (measured ${month}).`,
    socHeading: 'SOC 2 report summary',
    socSummary: (until: string) => `Report: SOC 2 Type II, issued by an independent auditor. The report is valid until ${until}.`,
    note: 'Fictional sample data for Substantiate. Not a real product or report.',
  },
  register: {
    soc2: 'SOC 2 Type II report',
    teams: 'Active customer teams',
    benchmark: 'Export speed benchmark',
    benchmarkSubject: 'export speed',
    benchmarkBaseline: 'than v3.6',
    renewable: 'Renewable electricity',
    renewableText: 'Our EU data centres run on 100% renewable electricity (2026 audit)',
  },
  epics: { smart: 'Smart Export', audit: 'Audit Log' },
  company: 'Acme Notes',
} as const;

// ---------------------------------------------------------------------------
// Claims panel, byline and shared helpers (brief 11.2, 11.3, 11.4, 11.7).
// Template functions take positional string/number arguments only.
// ---------------------------------------------------------------------------
export const timeCopy = {
  justNow: 'just now',
  utcDate: (date: string | number) => `${date} UTC`,
  minutesAgo: (n: string | number) => `${n} min ago`,
  hoursAgo: (n: string | number) => `${n} h ago`,
  daysAgo: (n: string | number) => `${plural(n, 'day')} ago`,
} as const;

export const bylineCopy = {
  neverTitle: 'Check claims',
  neverTooltip: "Check this page's claims against your evidence (not legal advice)",
  checkingTitle: 'Checking claims…',
  allSupportedTitle: 'Claims: all supported',
  lastChecked: (when: string | number) => `Last checked ${when}`,
  attentionTitle: (n: string | number) => `Claims: ${n} need attention`,
  notSupportedTitle: (n: string | number) => `Claims: ${n} not supported`,
  noneFoundTitle: 'Claims: none found',
  changedTitle: 'Claims: page changed, check again',
} as const;

export const panelCopy = {
  modeLabel: { ai: 'AI check', basic: 'Basic check' },
  headerLine: (when: string | number, mode: string, regions: string) => `Checked ${when} · ${mode} · ${regions} rules`,
  rechecked: (when: string | number) => `Last re-checked ${when}`,
  reverify: 'Re-verify',
  checkAgain: 'Check again',
  checkClaims: 'Check claims',
  firstRunTitle: 'Check this page against your evidence',
  firstRunBody:
    'Substantiate finds factual claims on this page (availability, release timing, performance, security standards, customer numbers, environmental) and checks each one against Jira, Confluence and your evidence register.',
  progressQueued: 'Reading the page…',
  progressFinding: 'Finding claims…',
  progressChecking: 'Checking evidence…',
  noClaims: "No checkable claims found. Opinions and vague praise aren't checked.",
  capReached: (cap: string | number) => `The daily limit of ${plural(cap, 'AI check')} was reached, so this was a basic check.`,
  llmUnavailable: 'AI extraction was unavailable, so this was a basic check.',
  pageChanged: 'This page changed after the last check. Check again to see current results.',
  failedTitle: "The check didn't finish",
  failedBody: 'Nothing was changed on the page. Try again in a moment.',
  tryAgain: 'Try again',
  timedOut: 'The check is taking longer than expected. Try again in a moment.',
  loadFailed: "The claims couldn't be loaded.",
  footer: 'Automated check against evidence on file. Not legal advice.',
  howVerdictsWork: 'How verdicts work',
  hideHowVerdictsWork: 'Hide how verdicts work',
  sourceLabel: { jira: 'Jira', confluence: 'Confluence', register: 'Register', graph: 'Graph', library: 'Library' },
  asOf: (date: string | number) => `as of ${date}`,
  hiddenEvidence: "Evidence in a project you can't view.",
  hiddenReason: "Based on evidence in a project you can't view.",
  /** The part of hiddenReason without punctuation, to recognise a masked pinned comment read back from Confluence. */
  hiddenReasonStem: 'Based on evidence in a project',
  suggestedWording: 'Suggested wording',
  suggestion: 'Suggestion',
  applyWording: 'Apply wording',
  pinComment: 'Pin comment',
  commentPinned: 'Comment pinned',
  pinFailedTag: "Couldn't pin a comment here",
  changeEvidence: 'Change evidence',
  sendToLegal: 'Send to legal',
  sendToLegalConfirm: 'Send to legal',
  legalNotePlaceholder: 'Optional note for the reviewer',
  actionsFor: (claim: string | number) => `Actions for '${claim}'`,
  dismiss: 'Dismiss',
  restore: 'Restore',
  askCounsel: 'Ask Claims Counsel',
  actionLabel: {
    apply: (claim: string | number) => `Apply wording to '${claim}'`,
    pin: (claim: string | number) => `Pin comment on '${claim}'`,
    change: (claim: string | number) => `Change evidence for '${claim}'`,
    legal: (claim: string | number) => `Send '${claim}' to legal`,
    dismiss: (claim: string | number) => `Dismiss '${claim}'`,
    restore: (claim: string | number) => `Restore '${claim}'`,
    ask: (claim: string | number) => `Ask Claims Counsel about '${claim}'`,
  },
  withLegal: (key: string | number) => `With legal: ${key}`,
  approvedBy: (who: string | number, date: string | number) => `Approved by ${who} on ${date}`,
  approvedRewrite: (date: string | number, wording: string | number) => `Legal approved the suggested wording on ${date}: '${wording}'. Apply it to use the approved version.`,
  approvedRewriteHidden: (date: string | number) => `Legal approved the suggested wording on ${date}.`,
  approvedLead: 'Approved by',
  approvedTail: (date: string | number) => (date ? `on ${date}` : ''),
  legalRejected: 'Legal rejected this wording',
  stateFixed: 'Wording applied',
  stateDismissed: 'Dismissed',
  resolvedHeading: (n: string | number) => `Resolved (${n})`,
  askPrompt: (claim: string | number, verdict: string | number, reason: string | number) =>
    `The claim "${claim}" was checked and the result is "${verdict}": ${reason} What evidence would support it, and what could we say instead?`,
  // action results and errors
  versionMessage: 'Substantiate: applied suggested wording',
  applied: 'Wording applied to the page.',
  applyChanged: 'This page changed; check again first.',
  applyCannot: "This claim can't be changed automatically here. Edit the page by hand.",
  applyFailed: "The page couldn't be updated. You may not have permission to edit it.",
  pinned: 'Comment pinned on the page.',
  pinFailed: "Confluence couldn't anchor a comment on this text. The claim is still checked here.",
  pinNoAnchor: 'This claim has no single stretch of text to attach a comment to.',
  legalSent: (key: string | number) => `Sent to legal as ${key}.`,
  legalNoProject: 'Choose a legal project in the ledger Settings tab first.',
  legalAlready: (key: string | number) => `This claim is already with legal (${key}).`,
  legalFailed: "The legal work item couldn't be created. Check that you can create work items in the legal project.",
  actionFailed: 'That did not work. Try again.',
  notFound: 'This claim is no longer on file. Check the page again.',
  cantReadPage: "This page couldn't be read. You may not have permission to view it.",
  pageTooLarge: 'This page is too large to check. Try a shorter page.',
  pickSomething: 'Pick at least one item, or choose None.',
  noteTooLong: 'The note is too long. Use 1,000 characters or fewer.',
  askUnavailable: "Rovo isn't available on this site.",
  // change evidence
  changeTitle: (claim: string | number) => `Change evidence: ${claim}`,
  tabJira: 'Jira',
  tabRegister: 'Register',
  tabNone: 'None',
  jiraHelp: 'Search epics, work items and versions. Pick the one that holds the evidence for this claim.',
  jiraSearch: 'Search Jira',
  jiraSearchPlaceholder: 'For example, Smart Export',
  jiraNoResults: 'Nothing found. Try another word.',
  jiraPicked: (label: string | number) => `Selected: ${label}`,
  kindIssue: 'Work item',
  kindVersion: 'Version',
  registerHelp: 'Pick one or more entries from the evidence register.',
  registerEmpty: 'The register is empty. Add entries in the ledger, Evidence tab.',
  noneHelp: 'Use no evidence for this claim. It will show as No evidence found until you pick something else.',
  save: 'Save and re-verify',
  cancel: 'Cancel',
  saved: 'Evidence saved and the claim re-verified.',
  saving: 'Saving…',
} as const;

export const settingsCopy = {
  errors: {
    regions: 'Choose EU, US or both.',
    int: (label: string | number, min: string | number, max: string | number) => `${label} must be a whole number from ${min} to ${max}.`,
    projects: 'Use project keys separated by commas, for example ACME, WEB.',
    legalProject: 'Use a project key such as LEG.',
    model: 'Enter a model name.',
    company: 'Use 80 characters or fewer.',
  },
  labels: {
    benchmarkMaxAgeMonths: 'Benchmark freshness limit (months)',
    metricMaxAgeDays: 'Count freshness limit (days)',
    certWarningDays: 'Certificate expiry warning (days)',
    dailyCheckCap: 'AI checks per day',
    maxPageChars: 'Page characters checked',
    maxTextChars: 'Text characters checked (Rovo and MCP)',
  },
} as const;

export const companyCopy = {
  fallback: 'Our company',
} as const;

export const legalCopy = {
  summary: (claim: string | number) => `Legal review: ${claim}`,
  label: 'substantiate-review',
  intro: 'Substantiate asks legal to review this marketing claim. It is an automated check against evidence on file, not legal advice.',
  claimHeading: 'Claim',
  verdictHeading: 'Result',
  reasonHeading: 'Why',
  evidenceHeading: 'Evidence',
  suggestedHeading: 'Suggested wording',
  pageHeading: 'Page',
  noteHeading: 'Note from the requester',
  noEvidence: 'No evidence was found.',
  verdictLine: (verdict: string | number, type: string | number) => `${verdict} (${type})`,
  evidenceItem: (label: string | number, value: string | number, asOf: string | number) => `${label}: ${value}${asOf ? ` (as of ${asOf})` : ''}`,
} as const;

export const inlineCommentCopy = {
  body: (verdict: string | number, reason: string | number) => `Substantiate · ${verdict}: ${reason}`,
  suggested: (rewrite: string | number) => ` Suggested: '${rewrite}'.`,
  tail: ' Open Check claims for evidence. Not legal advice.',
} as const;

// ---------------------------------------------------------------------------
// Tripwire footer comment (brief 10.5). The reason given is generic on purpose: everyone who can read the page sees
// it, including people who can't see the Jira items behind it.
// ---------------------------------------------------------------------------
export const footerCopy = {
  opening: (because: string | number) => `Substantiate re-checked this page because ${because}.`,
  count: (n: string | number) => `${plural(n, 'claim')} changed:`,
  line: (claim: string | number, from: string | number, to: string | number) => `'${claim}': ${from} → ${to}`,
  closing: 'Open Check claims on this page to review. Automated check, not legal advice.',
  because: {
    jira: 'a linked Jira work item or release changed',
    scheduled: 'a scheduled check found that dates or evidence had moved on',
    manual: 'someone ran the tripwires',
  },
} as const;

// ---------------------------------------------------------------------------
// Legal loop (brief 11.6, done in the Library tab). The comments go on the legal review work item.
// ---------------------------------------------------------------------------
export const reviewCopy = {
  heading: 'Waiting for legal',
  empty: 'Nothing waiting for legal.',
  intro: 'Decisions are recorded as a comment on the Jira work item, in your name. If you cannot comment there, nothing changes.',
  approveWritten: 'Approve as written',
  approveSuggested: 'Approve suggested wording',
  reject: 'Reject',
  notePlaceholder: 'Optional note, added to the Jira comment',
  approved: (key: string | number) => `Approved. ${key} has the comment.`,
  approvedSuggested: (key: string | number) => `Suggested wording approved. ${key} has the comment; the page is unchanged.`,
  rejected: (key: string | number) => `Rejected. ${key} has the comment.`,
  notMoved: (key: string | number) => `${key} could not be moved to Done; move it by hand.`,
  notWaiting: 'This claim is no longer waiting for legal.',
  changed: 'This claim changed since you opened it. Refresh and look again.',
  cannotComment: (key: string | number) => `Couldn't comment on ${key}. You may not have permission, so nothing was changed.`,
  commentApproved: (claim: string | number) => `Substantiate: approved as written: “${claim}”`,
  commentSuggested: (claim: string | number, wording: string | number) => `Substantiate: approved suggested wording for “${claim}”: “${wording}”`,
  commentRejected: (claim: string | number) => `Substantiate: rejected: “${claim}”`,
  commentNote: (note: string | number) => `Note: ${note}`,
  commentRetired: (wording: string | number) => `Substantiate: retired the approved wording “${wording}”`,
  retire: 'Retire',
  retireConfirm: (wording: string | number) => `Retire the approval of “${wording}”? Claims approved with it go back to open and can be sent to legal again.`,
  retireConfirmButton: 'Yes, retire',
  retired: (n: string | number) => `Approval retired. ${plural(n, 'claim')} reopened.`,
  notApproved: 'That wording is not approved any more.',
} as const;

// ---------------------------------------------------------------------------
// Claims ledger (brief 11.5)
// ---------------------------------------------------------------------------
export const ledgerCopy = {
  heading: 'Claims ledger',
  tabAtRisk: 'At risk',
  tabLibrary: 'Library',
  tabEvidence: 'Evidence',
  tabActivity: 'Activity',
  tabSettings: 'Settings',
  loading: 'Loading…',
  loadFailed: "This list couldn't be loaded.",
  refresh: 'Refresh',
  footer: 'Automated check against evidence on file. Not legal advice.',
  // at risk
  atRiskIntro: 'Claims on your pages that are not supported or need attention. Open Check claims on a page to act on them.',
  atRiskEmpty: 'Nothing at risk on the pages you can see.',
  runTripwires: 'Run tripwires now',
  tripwiresStarted: (n: string | number) => `Re-checking ${plural(n, 'claim')} against release dates and evidence. Refresh in a few seconds.`,
  tripwiresNothing: 'No claim has evidence bound to it yet.',
  tripwiresFailed: "The tripwires couldn't be started. Try again.",
  colClaim: 'Claim',
  colVerdict: 'Result',
  colPage: 'Page',
  colOwner: 'Owner',
  colChanged: 'Changed',
  colEvidence: 'Evidence',
  noEvidenceShort: 'Nothing on file',
  // UI Kit's Text needs content: these stand in for a table cell with nothing to show.
  blank: '—',
  siteWide: 'Whole site',
  unknownOwner: 'Unknown',
  // library
  libraryIntro: 'Wording legal has approved, and whether its evidence still supports it.',
  libraryEmpty: 'No approved claims yet. Claims sent to legal appear here once approved.',
  colWording: 'Wording',
  colType: 'Type',
  colApprovedBy: 'Approved by',
  colApprovedAt: 'Approved on',
  colStatus: 'Status',
  statusSupported: 'Still supported',
  statusChanged: 'Evidence changed',
  statusUnused: 'Not used on a page yet',
  statusRetired: 'Retired',
  jiraRefs: (n: string | number) => plural(n, 'Jira item'),
  // evidence register
  evidenceIntro: 'The evidence register: certificates, counts, benchmarks and notes that claims are checked against.',
  evidenceEmpty: 'The register is empty. Add an entry, or load the sample launch in Settings.',
  addEvidence: 'Add evidence',
  delete: 'Delete',
  deleteConfirm: (title: string | number) => `Delete '${title}'? Claims that use it are checked again. This can't be undone.`,
  deleteConfirmButton: 'Yes, delete',
  deleted: (n: string | number) => `Entry deleted. ${plural(n, 'claim')} re-verified.`,
  edit: 'Edit',
  editLabel: (title: string | number) => `Edit '${title}'`,
  colTitle: 'Title',
  colKind: 'Kind',
  colValue: 'Value',
  colDates: 'Dates',
  colLink: 'Link',
  openLink: 'Open',
  validUntil: (d: string | number) => `Valid until ${d}`,
  asOf: (d: string | number) => `As of ${d}`,
  formAddTitle: 'Add evidence',
  formEditTitle: 'Edit evidence',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  savedAdded: (n: string | number) => `Entry added. ${plural(n, 'claim')} re-verified.`,
  savedUpdated: (n: string | number) => `Entry saved. ${plural(n, 'claim')} re-verified.`,
  saveFailed: "The entry couldn't be saved.",
  notFound: 'That entry no longer exists.',
  fields: {
    kind: 'Kind',
    claimType: 'Claim type',
    title: 'Title',
    subject: 'Subject (feature, product or metric)',
    standard: 'Standard (for certificates, for example SOC 2)',
    value: 'Value',
    unit: 'Unit (for example teams, x, rating)',
    versionTested: 'Version tested',
    asOf: 'Measured on',
    validUntil: 'Valid until',
    flags: 'Flags',
    details: 'Details (scope, baseline or the specific fact)',
    link: 'Link or Confluence page id',
  },
  kinds: { certificate: 'Certificate or report', metric: 'Count or rating', benchmark: 'Benchmark', note: 'Note' },
  flagLabels: {
    recognised_excellence: 'Recognised excellent environmental performance',
    not_offset_based: 'Not based on offsetting',
    independent_verification: 'Independently verified',
    plan: 'Plan on file',
  },
  errors: {
    required: (label: string | number) => `${label} is required.`,
    tooLong: (label: string | number, max: string | number) => `${label} must be ${max} characters or fewer.`,
    number: 'Enter a number, for example 412 or 2.1.',
    date: 'Use a date in the form YYYY-MM-DD.',
    link: 'Enter a web address starting with https://, or a Confluence page id.',
    choose: (label: string | number) => `Choose a ${label}.`,
  },
  // activity
  activityEmpty: 'Nothing has happened yet. Check a page to start.',
  colWhen: 'When',
  colWhat: 'What happened',
  colWho: 'Who',
  app: 'Substantiate',
  events: {
    check_done: (n: string | number, mode: string) => `Page checked: ${plural(n, 'claim')}, ${mode}`,
    verdict_changed: (claim: string | number, from: string, to: string) => `'${claim}': ${from} → ${to}`,
    evidence_added: (title: string | number) => `Register entry added: ${title}`,
    evidence_updated: (title: string | number) => `Register entry changed: ${title}`,
    evidence_deleted: (title: string | number) => `Register entry deleted: ${title}`,
    evidence_bound: (claim: string | number) => `Evidence changed for '${claim}'`,
    sent_to_legal: (claim: string | number, key: string | number) => `'${claim}' sent to legal as ${key}`,
    approved: (claim: string | number) => `'${claim}' approved`,
    approved_suggested: (claim: string | number, wording: string | number) => `Suggested wording approved for '${claim}': '${wording}'`,
    retired: (wording: string | number) => `Approval retired: '${wording}'`,
    rejected: (claim: string | number) => `'${claim}' rejected`,
    rewrite_applied: (claim: string | number, rewrite: string | number) => `'${claim}' changed to '${rewrite}'`,
    comment_posted: (claim: string | number) => `Comment pinned on '${claim}'`,
    footer_posted: (n: string | number) => `Footer comment posted: ${plural(n, 'claim')} changed`,
    settings_changed: (changes: string) => `Settings changed: ${changes}`,
  },
  settingChange: (label: string, from: string | number, to: string | number) => `${label}: ${from} → ${to}`,
  settingKeys: {
    regions: 'Rule regions',
    eu_consumer_facing: 'EU consumer copy',
    benchmark_max_age_months: 'Benchmark freshness limit (months)',
    metric_max_age_days: 'Count freshness limit (days)',
    cert_warning_days: 'Certificate expiry warning (days)',
    evidence_projects: 'Evidence projects',
    legal_project_key: 'Legal project',
    daily_check_cap: 'AI checks per day',
    max_page_chars: 'Page characters checked',
    max_text_chars: 'Text characters checked',
    llm_model: 'Model',
    company_name: 'Company name',
  },
  valueOn: 'on',
  valueOff: 'off',
  valueNone: 'none',
  valueAllProjects: 'all visible',
  // settings
  settingsHeading: 'Check settings',
  regions: 'Rule regions',
  euConsumer: 'Copy is aimed at EU consumers',
  euConsumerHelp: 'Turn off for business-to-business copy: EU green-wording rules then downgrade from Restricted to Needs qualifier.',
  evidenceProjects: 'Jira projects to search for evidence (none selected: all you can see)',
  legalProject: 'Jira project for legal review items',
  legalProjectPlaceholder: 'Choose a project',
  model: 'Model',
  company: 'Company name (used in suggested wording)',
  saveSettings: 'Save settings',
  settingsSaved: 'Settings saved.',
  settingsFailed: "The settings couldn't be saved.",
  fixErrors: 'Check the highlighted fields.',
} as const;

// ---------------------------------------------------------------------------
// Rovo actions and MCP tools (brief 12.2). Read by an assistant, which repeats it to a person.
// ---------------------------------------------------------------------------
export const actionCopy = {
  note: 'Automated check against evidence on file. Not legal advice.',
  draftTitle: 'Draft copy',
  groupCount: {
    not_supported: (n: string | number) => `${n} not supported`,
    attention: (n: string | number) => `${n} need attention`,
    ok: (n: string | number) => `${n} supported`,
  },
  noText: 'Send the marketing copy to check, up to 3,000 characters.',
  truncated: (max: string | number) => `Only the first ${max} characters of this text were checked. Send the rest separately.`,
  jiraUnavailable: "Jira couldn't be read for this person, so claims about releases show less evidence than there may be.",
  hiddenEvidence: "This approved wording rests on evidence in a project you can't view, so it couldn't be checked for you.",
  unknownRegion: (asked: string | number, used: string | number) => `There are no rules for ${asked} here; checked with ${used} rules.`,
  shortened: (shown: string | number, total: string | number) => `Showing the first ${shown} of ${total}; the rest didn't fit.`,
  failed: 'That did not work. Try again in a moment.',
  noPage: 'Open a Confluence page first, or give a page id.',
  notChecked: 'Not checked yet; open Check claims on the page.',
  checkRunning: 'A check is running on this page now. These are the results from before it.',
  approvedOn: (date: string | number) => `Legal approved this wording on ${date}`,
  noQuery: 'Name a feature, product, standard or metric to look for.',
  evidenceFound: (n: string | number, query: string | number) => `${plural(n, 'piece')} of evidence found for '${query}'`,
  evidenceNone: (query: string | number) =>
    `Nothing on file matches '${query}'. Evidence could be a Jira release or work item with that name, or an entry in the evidence register (Apps, Substantiate, Evidence).`,
  approvedCount: (n: string | number) => plural(n, 'approved claim'),
  approvedMatching: (n: string | number, topic: string | number) => `${plural(n, 'approved claim')} about '${topic}'`,
  approvedNoMatch: (topic: string | number, n: string | number) => `No approved claim mentions '${topic}'. Showing all ${n}.`,
  approvedNone: 'No approved claims yet. Claims sent to legal appear here once approved.',
  atRiskCount: (n: string | number) => `${plural(n, 'claim')} not supported or needing attention`,
  atRiskMore: (shown: string | number, total: string | number) => `Showing the ${shown} most recently changed of ${total}.`,
  atRiskNone: 'Nothing at risk on the pages you can see.',
  legalNeedsPageClaim: 'Only claims checked on a Confluence page can go to legal. Put the copy on a page, open Check claims there, then send it.',
} as const;
