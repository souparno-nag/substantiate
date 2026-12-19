import type { EventRecord } from '../data/events';
import { ownersOf, footerDoc, pendingNotice, PENDING_LOOKBACK_MS, refreshedPinnedBody } from '../shared/footer';
import { describeError } from '../shared/errors';
import { RESOLVED_STATES } from '../shared/records';
import type { CheckRecord, ClaimRecord } from '../shared/records';
import type { Ref, TripwireJob } from '../shared/tripwire';
import { reverifyClaims } from './reverify';
import type { Deps } from './ports';

// The tripwire consumer (brief 7.3 flows 2 and 3, 10.5): re-verify (asApp, no LLM), then tell people: refresh the
// pinned comment, and post at most one footer comment per page per six hours.

export interface TripwireDeps extends Deps {
  tripwire: {
    claimIdsByRef(kind: Ref['kind'], id: string): Promise<string[]>;
    touchChecked(ids: string[], at: string): Promise<void>;
    listNoticeEvents(contentId: string, sinceIso: string): Promise<EventRecord[]>;
    pagesWithChanges(sinceIso: string): Promise<string[]>;
    latestDoneCheck(contentId: string): Promise<CheckRecord | null>;
    setInlineComment(claimId: string, commentId: string | null): Promise<void>;
  };
  confluence: {
    getPageOwner(pageId: string): Promise<{ found: boolean; ownerId: string | null }>;
    createFooterComment(pageId: string, adf: unknown): Promise<boolean>;
    getPinnedComment(commentId: string): Promise<{ version: number; body: string } | null>;
    updatePinnedComment(commentId: string, version: number, storageBody: string): Promise<boolean>;
  };
}

export interface TripwireResult {
  claims: number;
  changed: number;
  comments: number;
}

export async function runTripwire(deps: TripwireDeps, job: TripwireJob, nowIso: string): Promise<TripwireResult> {
  const { store, tripwire } = deps;
  const since = new Date(Date.parse(nowIso) - PENDING_LOOKBACK_MS).toISOString();
  if (job.kind === 'notices') {
    let comments = 0;
    for (const page of await tripwire.pagesWithChanges(since)) comments += await notifyPage(deps, page, since, nowIso);
    return { claims: 0, changed: 0, comments };
  }

  const ids = job.kind === 'refs' ? (await Promise.all(job.refs.map((r) => tripwire.claimIdsByRef(r.kind, r.id)))).flat() : job.claimIds;
  const claims = (await store.getClaims(Array.from(new Set(ids)))).filter((c) => !RESOLVED_STATES.includes(c.state));
  if (!claims.length) return { claims: 0, changed: 0, comments: 0 };

  const actor = job.kind === 'claims' && job.actor ? job.actor : 'app';
  const results = await reverifyClaims(deps, claims.map((c) => c.id), nowIso, actor, job.trigger);
  await tripwire.touchChecked(claims.map((c) => c.id), nowIso);

  const byId = new Map(claims.map((c) => [c.id, c]));
  for (const r of results) {
    if (r.textChanged) await refreshPinned(deps, byId.get(r.id)!, r);
  }
  // Also pages whose verdicts didn't change this time: a held-back comment may be due.
  let comments = 0;
  for (const page of new Set(claims.map((c) => c.contentId))) comments += await notifyPage(deps, page, since, nowIso);
  return { claims: claims.length, changed: results.filter((r) => r.before !== r.after).length, comments };
}

/** A failure here never stops the other comments (ids and status only in the log; never page text). */
async function refreshPinned(deps: TripwireDeps, claim: ClaimRecord, now: { after: ClaimRecord['verdict']; reason: string; rewrite: string | null }): Promise<void> {
  const id = claim.inlineCommentId;
  if (!id || id === 'failed') return;
  try {
    const comment = await deps.confluence.getPinnedComment(id);
    if (!comment) return await deps.tripwire.setInlineComment(claim.id, null); // deleted by someone: Pin is offered again
    await deps.confluence.updatePinnedComment(id, comment.version, refreshedPinnedBody(comment.body, now.after, now.reason, now.rewrite));
  } catch (e) {
    console.error('pinned comment refresh failed', claim.id, describeError(e));
  }
}

/** Posts the page's waiting changes if a comment is due. Returns how many comments were posted (0 or 1). */
async function notifyPage(deps: TripwireDeps, contentId: string, since: string, nowIso: string): Promise<number> {
  try {
    const notice = pendingNotice(await deps.tripwire.listNoticeEvents(contentId, since), await deps.store.listClaims(contentId), nowIso);
    if (!notice) return 0;
    const page = await deps.confluence.getPageOwner(contentId);
    if (!page.found) return 0;
    const check = await deps.tripwire.latestDoneCheck(contentId);
    const posted = await deps.confluence.createFooterComment(contentId, footerDoc(notice, ownersOf(check?.ownerIds ?? null, page.ownerId)));
    if (!posted) return 0; // stays waiting for the next run
    await deps.store.insertEvent({ at: nowIso, kind: 'comment_posted', contentId, detail: { footer: true, claims: notice.changes.length, covers: notice.covers }, actor: 'app' });
    return 1;
  } catch (e) {
    console.error('footer comment failed', contentId, describeError(e));
    return 0;
  }
}
