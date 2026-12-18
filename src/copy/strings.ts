// All user-facing strings live here (diagnostics labels from M0, engine copy from M1).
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
  insertSelect: 'Insert and select a row',
  echo: 'Run echo query',
  owners: 'Run page owners query',
};
export const sampleParagraph =
  'Smart Export is available now on all plans. Trusted by 500+ teams, it runs 2x faster than before and is SOC 2 certified.';
export const stub = {
  ok: 'ok',
};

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
  removeFailedNote: 'Some items could not be deleted, so the sample record was kept. Fix the cause (permissions are the usual one) and click Remove sample again.',
  noSpaces: 'No Confluence spaces found. Create a space first.',
  doneTitle: 'Sample loaded',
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
} as const;
