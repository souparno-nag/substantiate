// Shared engine types (brief sections 8, 9, 10). Pure TypeScript: no Forge imports.

export const CLAIM_TYPES = ['availability', 'timing', 'performance', 'security', 'social_proof', 'environmental'] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const VERDICTS = ['supported', 'needs_qualifier', 'stale', 'contradicted', 'no_evidence', 'restricted'] as const;
export type Verdict = (typeof VERDICTS)[number];

export type EnvKind = 'generic' | 'neutrality' | 'future_target' | 'specific' | 'none';

// ---------- ADF flattening (10.1) ----------
export interface Span {
  start: number; // offset in FlatDoc.text
  end: number;
  anchorable: boolean;
  block: number; // index into FlatDoc.blocks
}
export interface Block {
  start: number;
  end: number;
  kind: string;
  inExpand: boolean;
}
export interface FlatDoc {
  text: string;
  blocks: Block[];
  spans: Span[];
}
export interface Anchor {
  anchorText: string;
  matchIndex: number;
  matchCount: number;
}

// ---------- Claims ----------
export interface Period {
  start: string; // ISO date, inclusive
  end: string; // ISO date, inclusive
  label: string; // "February 2027", "Q1 2027", "12 Feb 2027"
}

export interface Facts {
  // performance
  value?: number;
  unit?: 'x' | '%';
  superlative?: boolean;
  establishment?: boolean;
  // social proof
  plus?: boolean;
  numberToken?: string; // the number text as written, e.g. "500+" or "10k+"
  unitFamily?: 'teams' | 'organisations' | 'people' | 'rating';
  unitWord?: string; // 'teams'
  // security
  standard?: string; // normalised: "SOC 2"
  certified?: boolean;
  // availability
  universalScope?: boolean;
  // timing
  period?: Period;
  // environmental
  envKind?: EnvKind;
  term?: string;
}

export interface Claim {
  claimText: string;
  sentence: string;
  start: number; // offsets of claimText in FlatDoc.text
  end: number;
  type: ClaimType;
  subject: string | null;
  facts: Facts;
  confidence: number;
  source: 'llm' | 'detector' | 'both';
  anchor: Anchor | null;
}

// ---------- Evidence ----------
export interface JiraVersion {
  id: string;
  name: string;
  projectKey: string;
  released: boolean;
  releaseDate: string | null; // ISO date
}
export interface JiraItem {
  id: string;
  key: string;
  summary: string;
  issueType: string;
  projectKey: string;
  statusName: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  resolutionDate: string | null;
  fixVersionIds: string[];
  url?: string;
}
export type EvidenceKind = 'certificate' | 'metric' | 'benchmark' | 'note';
export interface RegisterEntry {
  id: string;
  kind: EvidenceKind;
  claimType: ClaimType;
  title: string;
  subject: string | null;
  standard: string | null;
  valueNum: number | null;
  valueUnit: string | null;
  valueText: string | null;
  versionTested: string | null;
  asOf: string | null;
  validUntil: string | null;
  flags: string[];
  sourceUrl: string | null;
}
export interface GraphLine {
  label: string;
  value: string;
  asOf: string;
  url?: string;
}
export interface Bundle {
  jiraItems: JiraItem[];
  versions: JiraVersion[];
  register: RegisterEntry[];
  graph?: GraphLine[];
  library?: { id: string; approvedBy: string | null; approvedAt: string | null } | null;
}

export interface Policy {
  benchmarkMaxAgeMonths: number;
  metricMaxAgeDays: number;
  certWarningDays: number;
}
export interface CurrentVersion {
  name: string;
  number: string;
}
export interface Ctx {
  today: string; // ISO date, injected
  regions: string[];
  euConsumerFacing: boolean;
  policy: Policy;
  currentVersionByProject: Record<string, CurrentVersion | null>;
  company: string;
}

export interface EvidenceLine {
  source: 'jira' | 'confluence' | 'register' | 'graph' | 'library';
  label: string;
  value: string;
  asOf: string | null;
  url: string | null;
  visibleToUser?: boolean;
}
export interface VerifyResult {
  verdict: Verdict;
  reason: string;
  evidenceLines: EvidenceLine[];
  rewrite?: string;
  suggestion?: string;
}

// ---------- Binding ----------
export type RefKind = 'jira_issue' | 'jira_version' | 'evidence' | 'library';
export interface Binding {
  refKind: RefKind;
  refId: string;
  source: 'auto' | 'user' | 'library';
}
export interface LibraryEntry {
  id: string;
  canonicalText: string;
  claimType: ClaimType;
  bindings: Array<{ refKind: RefKind; refId: string }>;
  status: 'approved' | 'retired';
  approvedBy?: string | null;
  approvedAt?: string | null;
  /** The legal review work item that approved it. */
  legalIssueKey?: string | null;
}
