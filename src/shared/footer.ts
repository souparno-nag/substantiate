import { footerCopy, panelCopy } from '../copy/strings';
import type { EventRecord } from '../data/events';
import type { Verdict } from '../engine/types';
import { verdictMeta } from '../engine/verdict';
import { inlineCommentStorage } from './comments';
import { RESOLVED_STATES } from './records';
import type { ClaimRecord } from './records';
import { TRIPWIRE_TRIGGERS } from './tripwire';
import type { TripwireTrigger } from './tripwire';

// What a tripwire says on a page (brief 10.5, 11.4): the footer comment (at most one per page per six hours, the
// rest batched) and the refreshed pinned comment. Pure; `now` is a parameter.

export const FOOTER_WINDOW_MS = 6 * 3600 * 1000;
/** How far back a change can still be waiting to be announced. */
export const PENDING_LOOKBACK_MS = 7 * 24 * 3600 * 1000;

export interface Change {
  claimId: string;
  claim: string;
  from: Verdict;
  to: Verdict;
}
export interface Notice {
  changes: Change[];
  trigger: TripwireTrigger;
  /** Ids of the events this notice covers, recorded on the comment so they are announced once. */
  covers: string[];
}

type NoticeEvent = Pick<EventRecord, 'id' | 'at' | 'kind' | 'claimId' | 'detail'>;
const isFooter = (e: NoticeEvent) => e.kind === 'comment_posted' && e.detail?.footer === true;
const isTripwireChange = (e: NoticeEvent) => e.kind === 'verdict_changed' && TRIPWIRE_TRIGGERS.includes(e.detail?.trigger as TripwireTrigger);

/**
 * What the next footer comment on a page should say, or null: nothing is waiting, the last comment is under six
 * hours old, or the waiting changes cancel out. Each claim appears once, from the verdict it had before the first
 * unannounced change to the verdict it has now.
 */
export function pendingNotice(events: NoticeEvent[], claims: ClaimRecord[], nowIso: string): Notice | null {
  const footers = events.filter(isFooter);
  if (footers.some((f) => Date.parse(nowIso) - Date.parse(f.at) < FOOTER_WINDOW_MS)) return null;
  const announced = new Set(footers.flatMap((f) => (Array.isArray(f.detail?.covers) ? (f.detail.covers as string[]) : [])));
  const waiting = events.filter((e) => isTripwireChange(e) && !announced.has(e.id)).sort((a, b) => a.at.localeCompare(b.at));
  if (!waiting.length) return null;

  const first = new Map<string, Verdict>();
  for (const e of waiting) if (e.claimId && !first.has(e.claimId)) first.set(e.claimId, e.detail!.from as Verdict);
  const byId = new Map(claims.map((c) => [c.id, c]));
  const changes: Change[] = [];
  for (const [claimId, from] of first) {
    const c = byId.get(claimId);
    if (c && !RESOLVED_STATES.includes(c.state) && c.verdict !== from) changes.push({ claimId, claim: c.claimText, from, to: c.verdict });
  }
  if (!changes.length) return null;
  return { changes, trigger: waiting[waiting.length - 1].detail!.trigger as TripwireTrigger, covers: waiting.map((e) => e.id) };
}

type AdfNode = { type: string; attrs?: Record<string, unknown>; content?: AdfNode[]; text?: string };
const text = (t: string): AdfNode => ({ type: 'text', text: t });
const para = (content: AdfNode[]): AdfNode => ({ type: 'paragraph', content });

/** The footer comment, mentioning each page owner. */
export function footerDoc(notice: Pick<Notice, 'changes' | 'trigger'>, ownerIds: string[]): { type: 'doc'; version: 1; content: AdfNode[] } {
  const mentions = ownerIds.flatMap((id): AdfNode[] => [{ type: 'mention', attrs: { id } }, text(' ')]);
  return {
    type: 'doc',
    version: 1,
    content: [
      para([...mentions, text(`${footerCopy.opening(footerCopy.because[notice.trigger])} ${footerCopy.count(notice.changes.length)}`)]),
      {
        type: 'bulletList',
        content: notice.changes.map((c): AdfNode => ({
          type: 'listItem',
          content: [para([text(footerCopy.line(c.claim.replace(/\s+/g, ' ').trim(), verdictMeta(c.from).label, verdictMeta(c.to).label))])],
        })),
      },
      para([text(footerCopy.closing)]),
    ],
  };
}

/**
 * The new body of a pinned comment. One that was pinned by someone who couldn't see the evidence stays masked:
 * a background re-check has no viewer to ask, so it must not say more than the comment already did.
 */
export function refreshedPinnedBody(oldBody: string, verdict: Verdict, reason: string, rewrite: string | null): string {
  const masked = oldBody.includes(panelCopy.hiddenReasonStem);
  return inlineCommentStorage(verdictMeta(verdict).label, masked ? panelCopy.hiddenReason : reason, masked ? null : rewrite);
}

/** Owner account ids as stored on a check ("a,b"), else the page's owner. */
export function ownersOf(checkOwnerIds: string | null, pageOwnerId: string | null): string[] {
  const stored = (checkOwnerIds ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return stored.length ? Array.from(new Set(stored)) : pageOwnerId ? [pageOwnerId] : [];
}
