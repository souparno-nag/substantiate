import { actionCopy, panelCopy } from '../copy/strings';
import { fmtDate } from '../engine/dates';
import { summarise } from '../engine/verdict';
import type { EvidenceLine } from '../engine/types';
import type { CardDTO, EvidenceLineDTO } from './panel';

// What a Rovo action or MCP tool returns (brief 12.2): JSON text, at most about 15 KB, always ending its note with
// the not-legal-advice line. Built from the same masked cards the panel shows. Pure.

export const MAX_RESULT_BYTES = 15_000;

export interface EvidenceOut {
  source: EvidenceLine['source'];
  label: string;
  value: string;
  asOf: string | null;
  url: string | null;
}
export interface ClaimOut {
  id?: string;
  claim: string;
  type: string;
  verdict?: string;
  reason?: string;
  evidence?: EvidenceOut[];
  suggested?: string;
  suggestion?: string;
  status?: string;
  page?: { title: string; url: string | null };
  approvedOn?: string | null;
  changedOn?: string;
  previousVerdict?: string;
  changedBecause?: string;
}
export interface ActionResult {
  summary: string;
  claims?: ClaimOut[];
  evidence?: EvidenceOut[];
  issue?: string;
  mode?: 'ai' | 'basic';
  /** Sentences put before the not-legal-advice line in `note`. */
  notices?: string[];
}

export const evidenceOut = (l: Omit<EvidenceLineDTO, 'hidden'>): EvidenceOut => ({ source: l.source, label: l.label, value: l.value, asOf: l.asOf, url: l.url });

/** Where a claim stands with legal, in words, or undefined. */
function statusOf(card: CardDTO): string | undefined {
  const on = card.approval?.at ? fmtDate(card.approval.at.slice(0, 10)) : '';
  if (card.state === 'rejected') return panelCopy.legalRejected;
  if (card.state === 'with_legal' && card.legalIssueKey) return panelCopy.withLegal(card.legalIssueKey);
  if (!on) return undefined;
  return card.state === 'approved_rewrite' ? panelCopy.approvedRewriteHidden(on) : actionCopy.approvedOn(on);
}

export function claimOut(card: CardDTO, id: string | null = card.id): ClaimOut {
  const status = statusOf(card);
  return {
    ...(id ? { id } : {}),
    claim: card.claimText,
    type: card.type,
    verdict: card.verdictLabel,
    reason: card.reason,
    evidence: card.lines.map(evidenceOut),
    ...(card.rewrite ? { suggested: card.rewrite } : {}),
    ...(card.suggestion ? { suggestion: card.suggestion } : {}),
    ...(status ? { status } : {}),
  };
}

/** "3 not supported, 2 need attention, 2 supported"; groups with no claims are left out. */
export function summaryOf(cards: Array<Pick<CardDTO, 'verdict'>>): string {
  const counts = summarise(cards.map((c) => c.verdict));
  const parts = (['not_supported', 'attention', 'ok'] as const).filter((g) => counts[g] > 0).map((g) => actionCopy.groupCount[g](counts[g]));
  return parts.join(', ') || panelCopy.noClaims;
}

/** The JSON text. A list that doesn't fit loses its last items (the least urgent come last), and the note says so. */
export function toJson(r: ActionResult, limit = MAX_RESULT_BYTES): string {
  const key = r.evidence && !r.claims ? 'evidence' : 'claims';
  const all: unknown[] = r[key] ?? [];
  const render = (n: number): string =>
    JSON.stringify({
      summary: r.summary,
      [key]: all.slice(0, n),
      ...(r.issue ? { issue: r.issue } : {}),
      ...(r.mode ? { mode: r.mode } : {}),
      note: [...(r.notices ?? []), ...(n < all.length ? [actionCopy.shortened(n, all.length)] : []), actionCopy.note].join(' '),
    });
  let n = all.length;
  let out = render(n);
  while (n > 0 && Buffer.byteLength(out, 'utf8') > limit) out = render(--n);
  return out;
}
