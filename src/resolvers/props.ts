import { bylineCopy } from '../copy/strings';
import { latestCheck, latestDoneCheck } from '../data/checks';
import { listClaims } from '../data/claims';
import { getPageVersion } from '../atlassian/confluence';
import { bylineState, checkInFlight, splitResolved, summariseCards } from '../shared/panel';
import type { CheckRecord, ClaimRecord } from '../shared/records';

// `dynamicProperties` for the byline item (brief 11.2). Runs on every page view and again when the panel closes,
// so it does two small reads and never throws: any failure leaves the default title.

export interface BylinePorts {
  latestCheck(contentId: string): Promise<CheckRecord | null>;
  latestDoneCheck(contentId: string): Promise<CheckRecord | null>;
  listClaims(contentId: string): Promise<ClaimRecord[]>;
  pageVersion(contentId: string): Promise<number | null>;
}

export async function computeBylineProps(ports: BylinePorts, contentId: string, nowIso: string): Promise<{ title: string; tooltip: string }> {
  const never = bylineState({ status: null, counts: { ok: 0, attention: 0, not_supported: 0 }, finishedAt: null, pageChanged: false }, nowIso);
  const latest = await ports.latestCheck(contentId);
  if (!latest) return never;
  if (checkInFlight(latest, nowIso)) return bylineState({ status: latest.status, counts: { ok: 0, attention: 0, not_supported: 0 }, finishedAt: null, pageChanged: false }, nowIso);

  const done = latest.status === 'done' ? latest : await ports.latestDoneCheck(contentId);
  if (!done) return never;
  const claims = await ports.listClaims(contentId);
  const cards = claims.map((c) => ({ verdict: c.verdict, state: c.state }));
  const counts = summariseCards(splitResolved(cards).active);
  const version = await ports.pageVersion(contentId);
  const pageChanged = version !== null && done.contentVersion !== null && version !== done.contentVersion;
  return bylineState({ status: 'done', counts, finishedAt: done.finishedAt, pageChanged }, nowIso);
}

export async function bylineProps(payload: { extension?: { content?: { id?: string } } }): Promise<{ title: string; tooltip: string }> {
  const fallback = { title: bylineCopy.neverTitle, tooltip: bylineCopy.neverTooltip };
  const id = payload?.extension?.content?.id;
  if (!id) return fallback;
  try {
    return await computeBylineProps(
      { latestCheck, latestDoneCheck, listClaims, pageVersion: (c) => getPageVersion(c, 'app').catch(() => null) },
      String(id),
      new Date().toISOString(),
    );
  } catch {
    return fallback;
  }
}
