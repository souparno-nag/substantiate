import { bylineCopy, claimTypeLabels, evidenceCopy, panelCopy } from '../copy/strings';
import { canApplyWording } from '../engine/apply';
import { verdictMeta, summarise as summariseVerdicts } from '../engine/verdict';
import type { VerdictGroup } from '../engine/verdict';
import type { Bundle, ClaimType, EvidenceLine, Verdict } from '../engine/types';
import type { CheckDoneDetail, CheckRecord, ClaimRecord, ClaimState, StoredFacts } from './records';
import { RESOLVED_STATES } from './records';
import { relativeTime } from './time';

// Pure panel logic: stored evidence, visibility masking, card building, ordering and the byline state.

export interface StoredLine extends EvidenceLine {
  /** Present on Jira lines, so the panel can check the viewer's visibility (brief 7.3). */
  ref?: { kind: 'jira_issue' | 'jira_version'; id: string; projectKey: string };
}
export interface StoredEvidence {
  lines: StoredLine[];
  suggestion?: string;
}

export function packEvidence(lines: StoredLine[], suggestion?: string): string {
  return JSON.stringify(suggestion ? { lines, suggestion } : { lines });
}
export function parseEvidence(json: string | null): StoredEvidence {
  if (!json) return { lines: [] };
  try {
    const v = JSON.parse(json) as StoredEvidence;
    return { lines: Array.isArray(v.lines) ? v.lines : [], suggestion: v.suggestion };
  } catch {
    return { lines: [] };
  }
}
export function parseFacts(json: string | null): StoredFacts {
  if (!json) return {};
  try {
    return JSON.parse(json) as StoredFacts;
  } catch {
    return {};
  }
}

/** Attaches the Jira issue or version a line came from (matching how the verifiers label them). */
export function annotateLines(lines: EvidenceLine[], bundle: Bundle): StoredLine[] {
  return lines.map((l): StoredLine => {
    if (l.source !== 'jira') return l;
    const item = bundle.jiraItems.find((i) => l.label === `${i.key} ${i.summary}`);
    if (item) return { ...l, ref: { kind: 'jira_issue', id: item.id, projectKey: item.projectKey } };
    const ver = bundle.versions.find((v) => v.name === l.label);
    if (ver) return { ...l, ref: { kind: 'jira_version', id: ver.id, projectKey: ver.projectKey } };
    return l;
  });
}

export interface Visibility {
  issueIds: Set<string>;
  projectKeys: Set<string>;
}
export const isHiddenLine = (l: StoredLine, v: Visibility | null): boolean => {
  if (!v || !l.ref) return false;
  return l.ref.kind === 'jira_issue' ? !v.issueIds.has(l.ref.id) : !v.projectKeys.has(l.ref.projectKey);
};

export interface EvidenceLineDTO {
  source: EvidenceLine['source'];
  label: string;
  value: string;
  asOf: string | null;
  url: string | null;
  hidden: boolean;
}

export interface CardDTO {
  id: string;
  claimText: string;
  type: ClaimType;
  typeLabel: string;
  verdict: Verdict;
  verdictLabel: string;
  group: VerdictGroup;
  lozenge: 'success' | 'moved' | 'removed';
  icon: string;
  reason: string;
  lines: EvidenceLineDTO[];
  rewrite: string | null;
  suggestion: string | null;
  state: ClaimState;
  legalIssueKey: string | null;
  /** The approval to show. `wording` is set when legal approved different words (state `approved_rewrite`). */
  approval: { by: string | null; at: string | null; wording?: string | null } | null;
  position: number;
  canApply: boolean;
  canPin: boolean;
  pinned: boolean;
  pinFailed: boolean;
  /** True when any evidence line is hidden from this viewer (reason and wording are then generic or withheld). */
  hasHidden: boolean;
  checkedAt: string;
}

export function buildCard(c: ClaimRecord, vis: Visibility | null, approval: CardDTO['approval'] = null): CardDTO {
  const meta = verdictMeta(c.verdict);
  const stored = parseEvidence(c.evidenceJson);
  const facts = parseFacts(c.factsJson);
  const hiddenFlags = stored.lines.map((l) => isHiddenLine(l, vis));
  const hasHidden = hiddenFlags.some(Boolean);
  const lines: EvidenceLineDTO[] = stored.lines.map((l, i) =>
    hiddenFlags[i]
      ? { source: l.source, label: panelCopy.hiddenEvidence, value: '', asOf: null, url: null, hidden: true }
      : // The engine's library line carries an account id; the card names the person itself.
        { source: l.source, label: l.label, value: l.source === 'library' && approval ? evidenceCopy.libraryNoWho() : l.value, asOf: l.asOf, url: l.url, hidden: false },
  );
  // The verdict stays, but what it was derived from (reason, wording) is withheld when evidence is hidden.
  // After "approve suggested wording", the wording to apply is what legal approved, not today's suggestion.
  const rewrite = hasHidden ? null : c.state === 'approved_rewrite' ? approval?.wording ?? null : c.rewrite;
  const open = !RESOLVED_STATES.includes(c.state);
  return {
    id: c.id,
    claimText: c.claimText,
    type: c.claimType,
    typeLabel: claimTypeLabels[c.claimType],
    verdict: c.verdict,
    verdictLabel: meta.label,
    group: meta.group,
    lozenge: meta.lozenge,
    icon: meta.icon,
    reason: hasHidden ? panelCopy.hiddenReason : c.reason,
    lines,
    rewrite,
    suggestion: hasHidden ? null : stored.suggestion ?? null,
    state: c.state,
    legalIssueKey: c.legalIssueKey,
    approval: approval && hasHidden ? { ...approval, wording: null } : approval,
    position: facts.position ?? 0,
    canApply: open && !!rewrite && canApplyWording(c.anchorText ? { anchorText: c.anchorText, matchIndex: c.matchIndex ?? 0, matchCount: c.matchCount ?? 1 } : null, c.claimText),
    canPin: open && !!c.anchorText && !c.inlineCommentId,
    pinned: !!c.inlineCommentId && c.inlineCommentId !== 'failed',
    pinFailed: c.inlineCommentId === 'failed',
    hasHidden,
    checkedAt: c.checkedAt,
  };
}

// ---------- ordering and summary ----------
const GROUP_RANK: Record<VerdictGroup, number> = { not_supported: 0, attention: 1, ok: 2 };

/** Not supported → Need attention → Supported, then position on the page (brief 11.3). */
export function sortCards<T extends Pick<CardDTO, 'group' | 'position' | 'id'>>(cards: T[]): T[] {
  return [...cards].sort((a, b) => GROUP_RANK[a.group] - GROUP_RANK[b.group] || a.position - b.position || a.id.localeCompare(b.id));
}
export function splitResolved<T extends Pick<CardDTO, 'state'>>(cards: T[]): { active: T[]; resolved: T[] } {
  return { active: cards.filter((c) => !RESOLVED_STATES.includes(c.state)), resolved: cards.filter((c) => RESOLVED_STATES.includes(c.state)) };
}
export const summariseCards = (cards: Array<Pick<CardDTO, 'verdict'>>): Record<VerdictGroup, number> => summariseVerdicts(cards.map((c) => c.verdict));

// ---------- the panel payload ----------
export interface PanelDTO {
  pageId: string;
  pageTitle: string;
  check: { id: string; status: CheckRecord['status']; mode: 'ai' | 'basic' | null; startedAt: string; finishedAt: string | null } | null;
  /** When claims were last re-checked after the check itself (brief 6.6), else null. */
  recheckedAt: string | null;
  basicReason: 'cap' | 'llm' | null;
  cap: number | null;
  truncatedAt: number | null;
  pageChanged: boolean;
  regions: string[];
  summary: Record<VerdictGroup, number>;
  cards: CardDTO[];
  resolved: CardDTO[];
  canLegal: boolean;
  now: string;
}

export function buildPanel(input: {
  pageId: string;
  pageTitle: string;
  check: CheckRecord | null;
  detail: CheckDoneDetail | null;
  pageVersion: number | null;
  cards: CardDTO[];
  regions: string[];
  canLegal: boolean;
  now: string;
}): PanelDTO {
  const { active, resolved } = splitResolved(input.cards);
  const c = input.check;
  const latest = input.cards.map((card) => card.checkedAt).sort().at(-1) ?? null;
  const recheckedAt = c?.finishedAt && latest && Date.parse(latest) > Date.parse(c.finishedAt) ? latest : null;
  return {
    pageId: input.pageId,
    pageTitle: input.pageTitle,
    check: c ? { id: c.id, status: c.status, mode: c.mode, startedAt: c.startedAt, finishedAt: c.finishedAt } : null,
    recheckedAt,
    basicReason: input.detail?.basicReason ?? null,
    cap: input.detail?.cap ?? null,
    truncatedAt: input.detail?.truncatedAt ?? null,
    pageChanged: !!c && c.status === 'done' && input.pageVersion !== null && c.contentVersion !== null && input.pageVersion !== c.contentVersion,
    regions: input.regions,
    summary: summariseCards(active),
    cards: sortCards(active),
    resolved: sortCards(resolved),
    canLegal: input.canLegal,
    now: input.now,
  };
}

// ---------- byline (brief 11.2) ----------
export interface BylineInput {
  status: CheckRecord['status'] | null;
  /** Counts over open claims: Supported / Need attention / Not supported. */
  counts: Record<VerdictGroup, number>;
  finishedAt: string | null;
  pageChanged: boolean;
}
export function bylineState(i: BylineInput, nowIso: string): { title: string; tooltip: string } {
  if (i.status === 'queued' || i.status === 'running') return { title: bylineCopy.checkingTitle, tooltip: '' };
  if (i.status !== 'done') return { title: bylineCopy.neverTitle, tooltip: bylineCopy.neverTooltip };
  if (i.pageChanged) return { title: bylineCopy.changedTitle, tooltip: '' };
  const total = i.counts.ok + i.counts.attention + i.counts.not_supported;
  if (i.counts.not_supported > 0) return { title: bylineCopy.notSupportedTitle(i.counts.not_supported), tooltip: '' };
  if (i.counts.attention > 0) return { title: bylineCopy.attentionTitle(i.counts.attention), tooltip: '' };
  const when = bylineCopy.lastChecked(relativeTime(nowIso, i.finishedAt));
  return { title: total === 0 ? bylineCopy.noneFoundTitle : bylineCopy.allSupportedTitle, tooltip: when };
}

/** Short quote of a claim for button labels and prompts. */
export function shortClaim(text: string, max = 60): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/** A check that has been queued or running for longer than this is treated as lost (the consumer's limit is 300 s). */
export const STUCK_MS = 10 * 60 * 1000;
export const checkInFlight = (c: Pick<CheckRecord, 'status' | 'startedAt'> | null, nowIso: string): boolean =>
  !!c && (c.status === 'queued' || c.status === 'running') && Date.parse(nowIso) - Date.parse(c.startedAt) < STUCK_MS;

// ---------- polling a running check (brief 7.3: every 1.5 s, at most 90 s) ----------
export const POLL_MS = 1500;
export const POLL_MAX_MS = 90_000;
const POLL_SLOW_AFTER = 10; // about 15 s at the base rate
const POLL_CAP_MS = 5000;
const POLL_ERROR_CAP_MS = 10_000;

/**
 * How long to wait before poll number `attempt` (0-based). Never under 1.5 s; slower once a check takes long, and
 * slower again after failed calls, so a stuck check can't use up the resolver rate limit.
 */
export function pollDelay(attempt: number, failures = 0): number {
  const slow = attempt < POLL_SLOW_AFTER ? POLL_MS : Math.min(POLL_MS * 1.5 ** (attempt - POLL_SLOW_AFTER + 1), POLL_CAP_MS);
  return failures > 0 ? Math.max(slow, Math.min(POLL_MS * 2 ** failures, POLL_ERROR_CAP_MS)) : Math.round(slow);
}
/** Failed calls in a row before the panel stops and says the check didn't finish. */
export const POLL_MAX_FAILURES = 4;
