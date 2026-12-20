import { normaliseText } from './hash';
import { normaliseStandard, unitFamilyOf } from './facts';
import type { Binding, Bundle, Claim, JiraItem, JiraVersion, LibraryEntry, RegisterEntry } from './types';

// 10.3 Binding (pure parts). The I/O (JQL search, loading rows) happens outside the engine and
// is passed in as candidates and register rows.

const STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'for', 'in', 'on', 'to', 'is', 'are', 'our', 'your', 'with', 'than', 'vs', 'by', 'at', 'as', 'it', 'its', 'now', 'new']);

function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 3 && w.endsWith('es') && /(s|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
export function tokens(s: string): string[] {
  return normaliseText(s)
    .split(' ')
    .filter((t) => t && !STOPWORDS.has(t))
    .map(stem);
}
export function jaccard(a: string, b: string): number {
  const x = new Set(tokens(a));
  const y = new Set(tokens(b));
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter++;
  return inter / (x.size + y.size - inter);
}

export interface BindInput {
  /** User bindings carried over from an earlier check of the same claim_hash. */
  priorUserBindings?: Binding[];
  library?: LibraryEntry[];
  /** Result of the JQL search for the claim's subject (max 5). */
  jiraCandidates?: JiraItem[];
  register?: RegisterEntry[];
}
export interface BindResult {
  bindings: Binding[];
  via: 'user' | 'library' | 'jira' | 'register' | 'none';
  /** Offered in Change evidence when no confident binding was made. */
  candidates: JiraItem[];
}

export function chooseJiraCandidate(subject: string, cands: JiraItem[]): { item: JiraItem | null; ambiguous: boolean } {
  if (!cands.length) return { item: null, ambiguous: false };
  const exact = cands.filter((c) => c.summary.trim().toLowerCase() === subject.trim().toLowerCase());
  const pool = exact.length ? exact : cands;
  const epics = pool.filter((c) => c.issueType.toLowerCase() === 'epic');
  if (epics.length === 1) return { item: epics[0], ambiguous: false };
  if (epics.length > 1) return { item: null, ambiguous: true };
  if (pool.length === 1) return { item: pool[0], ambiguous: false };
  return { item: null, ambiguous: true };
}

const metricFamily = (e: RegisterEntry) => unitFamilyOf(e.valueUnit);

export function registerMatches(claim: Claim, register: RegisterEntry[]): RegisterEntry[] {
  switch (claim.type) {
    case 'security':
      return register.filter((e) => e.kind === 'certificate' && !!claim.facts.standard && normaliseStandard(e.standard ?? '') === claim.facts.standard);
    case 'social_proof':
      // Only within the same unit family: teams / organisations / people / rating (brief 9.4).
      return register.filter((e) => e.kind === 'metric' && !!claim.facts.unitFamily && metricFamily(e) === claim.facts.unitFamily);
    case 'performance': {
      if (!claim.subject) return [];
      const subject = claim.subject;
      return register
        .filter((e) => e.kind === 'benchmark' && jaccard(subject, e.subject ?? e.title) >= 0.5)
        .sort((a, b) => jaccard(subject, b.subject ?? b.title) - jaccard(subject, a.subject ?? a.title));
    }
    case 'environmental':
      return register.filter((e) => e.claimType === 'environmental');
    case 'availability': {
      if (!claim.subject) return [];
      const subject = claim.subject;
      return register.filter((e) => e.kind === 'note' && e.claimType === 'availability' && jaccard(subject, e.subject ?? e.title) >= 0.5);
    }
    default:
      return [];
  }
}

function jiraBindings(item: JiraItem): Binding[] {
  return [
    { refKind: 'jira_issue', refId: item.id, source: 'auto' },
    ...item.fixVersionIds.map((id): Binding => ({ refKind: 'jira_version', refId: id, source: 'auto' })),
  ];
}
const evidenceBindings = (es: RegisterEntry[]): Binding[] => es.map((e) => ({ refKind: 'evidence', refId: e.id, source: 'auto' }));

export function bindClaim(claim: Claim, input: BindInput): BindResult {
  // 1. user bindings
  if (input.priorUserBindings?.length) return { bindings: input.priorUserBindings, via: 'user', candidates: [] };

  // 2. library. The whole sentence counts too: approved suggested wording is a sentence, and the model may quote
  //    only part of it. Exact equality either way, so nothing wider than the approved words ever matches.
  const norm = [normaliseText(claim.claimText), normaliseText(claim.sentence)];
  const lib = (input.library ?? []).find((l) => l.status === 'approved' && l.claimType === claim.type && norm.includes(normaliseText(l.canonicalText)));
  const approval: Binding[] = lib ? [{ refKind: 'library', refId: lib.id, source: 'library' }] : [];
  if (lib?.bindings.length) {
    return { via: 'library', candidates: [], bindings: [...lib.bindings.map((b): Binding => ({ refKind: b.refKind, refId: b.refId, source: 'library' })), ...approval] };
  }
  // Wording approved without evidence gives no confident binding (10.3): match it like any claim, so evidence
  // added later is found, and keep the approval.
  const out: Binding[] = [...approval];
  let via: BindResult['via'] = lib ? 'library' : 'none';
  let candidates: JiraItem[] = [];

  // 3. Jira (availability, timing, performance for the current-version rule)
  if ((claim.type === 'availability' || claim.type === 'timing' || claim.type === 'performance') && claim.subject) {
    const { item, ambiguous } = chooseJiraCandidate(claim.subject, input.jiraCandidates ?? []);
    if (item) {
      out.push(...jiraBindings(item));
      via = 'jira';
    } else if (ambiguous) candidates = input.jiraCandidates ?? [];
  }

  // 4. register. Performance and availability also need their register rows next to the Jira item
  //    (the benchmark itself; scope notes), so these two bind both.
  const reg = registerMatches(claim, input.register ?? []);
  if (reg.length) {
    // Performance binds the best match only; the others are alternatives, not additional evidence.
    out.push(...evidenceBindings(claim.type === 'performance' ? reg.slice(0, 1) : reg));
    if (via === 'none') via = 'register';
  }
  return { bindings: out, via, candidates };
}

export interface Pool {
  items: JiraItem[];
  versions: JiraVersion[];
  register: RegisterEntry[];
  library?: LibraryEntry[];
}

/** Resolves bindings into the evidence bundle the verifiers read. */
export function bundleFromBindings(bindings: Binding[], pool: Pool): Bundle {
  const ids = (k: string) => new Set(bindings.filter((b) => b.refKind === k).map((b) => b.refId));
  const issueIds = ids('jira_issue');
  const versionIds = ids('jira_version');
  const evidenceIds = ids('evidence');
  const items = pool.items.filter((i) => issueIds.has(i.id));
  for (const i of items) for (const v of i.fixVersionIds) versionIds.add(v);
  const libId = bindings.find((b) => b.refKind === 'library')?.refId;
  const lib = libId ? (pool.library ?? []).find((l) => l.id === libId) : undefined;
  return {
    jiraItems: items,
    versions: pool.versions.filter((v) => versionIds.has(v.id)),
    register: pool.register.filter((e) => evidenceIds.has(e.id)),
    library: lib ? { id: lib.id, approvedBy: lib.approvedBy ?? null, approvedAt: lib.approvedAt ?? null } : null,
  };
}
