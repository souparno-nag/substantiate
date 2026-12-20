import { actionCopy, footerCopy, verdictLabels } from '../copy/strings';
import type { EventRecord } from '../data/events';
import { riskClaims } from '../resolvers/ledgerFlows';
import type { LedgerPorts } from '../resolvers/ledgerFlows';
import { claimOut } from '../shared/actionResult';
import type { ActionResult, ClaimOut } from '../shared/actionResult';

// claims-at-risk (brief 12.2): the At risk tab's claims, most recently changed first, with what they were before.

export function pickLimit(input: unknown): number {
  const n = Math.floor(Number(input ?? 20));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 50) : 20;
}

/** The last recorded verdict change, if it led to the verdict the claim has now. */
function lastChange(e: EventRecord | undefined, verdict: string): Pick<ClaimOut, 'previousVerdict' | 'changedBecause'> {
  const from = e?.detail?.from;
  if (!e || e.detail?.to !== verdict || typeof from !== 'string' || !(from in verdictLabels)) return {};
  const trigger = e.detail?.trigger;
  const because = typeof trigger === 'string' && trigger in footerCopy.because ? footerCopy.because[trigger as keyof typeof footerCopy.because] : undefined;
  return { previousVerdict: verdictLabels[from as keyof typeof verdictLabels], ...(because ? { changedBecause: because } : {}) };
}

export async function claimsAtRisk(ports: LedgerPorts, input: { limit?: unknown }): Promise<ActionResult> {
  const [found, events] = await Promise.all([riskClaims(ports), ports.store.listEvents(200)]);
  if (!found.length) return { summary: actionCopy.atRiskNone, claims: [] };
  const latest = new Map<string, EventRecord>();
  for (const e of events) if (e.kind === 'verdict_changed' && e.claimId && !latest.has(e.claimId)) latest.set(e.claimId, e);
  const limit = pickLimit(input.limit);
  const sorted = [...found].sort((a, b) => b.changedAt.localeCompare(a.changedAt) || a.claim.id.localeCompare(b.claim.id));
  return {
    summary: actionCopy.atRiskCount(found.length),
    claims: sorted.slice(0, limit).map(({ claim, card, page, changedAt }) => ({
      ...claimOut(card),
      page: { title: page.title, url: page.url },
      changedOn: changedAt.slice(0, 10),
      ...lastChange(latest.get(claim.id), claim.verdict),
    })),
    notices: found.length > limit ? [actionCopy.atRiskMore(limit, found.length)] : [],
  };
}
