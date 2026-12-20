import { claimHash } from '../engine/hash';
import { reconcileClaims } from '../engine/reconcile';
import type { Binding, Bundle, Claim, VerifyResult } from '../engine/types';
import { describeError } from '../shared/errors';
import { annotateLines, packEvidence } from '../shared/panel';
import type { CheckDoneDetail, ClaimRecord, StoredFlat } from '../shared/records';
import { assessClaims, findClaims } from './assess';
import type { Deps } from './ports';

// The check-page consumer (brief 7.3 flow 1, asApp): extract → bind → verify → save. Page text is never logged.

export { startOfUtcDay } from './assess';

export interface RunResult {
  status: 'done' | 'failed' | 'skipped';
  claims?: number;
}

export async function runCheck(deps: Deps, checkId: string, nowIso: string): Promise<RunResult> {
  const { store, jira } = deps;
  const check = await store.getCheck(checkId);
  // A redelivered job for a finished check does nothing.
  if (!check || check.status === 'done' || check.status === 'failed') return { status: 'skipped' };
  await store.markRunning(checkId);
  const today = nowIso.slice(0, 10);

  try {
    if (!check.flatJson) throw new Error('No page text stored');
    const stored = JSON.parse(check.flatJson) as StoredFlat;
    const settings = await store.loadSettings();
    const register = await store.listEvidence();
    const library = await store.listApproved();

    const { claims, mode, basicReason, tokensIn, tokensOut } = await findClaims(deps, { title: stored.title, flat: stored.flat, nowIso, settings, register });
    const hashes = claims.map((c) => claimHash(c.claimText, c.type));

    // ---- continue the claims already on file for this page ----
    const existing = await store.listClaims(check.contentId);
    const rec = reconcileClaims(existing.map((e) => ({ id: e.id, claimHash: e.claimHash, matchIndex: e.matchIndex })), hashes);
    const existingById = new Map(existing.map((e) => [e.id, e]));
    const priorBindings = await store.listBindingsFor(existing.map((e) => e.id));

    const priorUser = (i: number) => (priorBindings.get(rec.existingIdFor[i] ?? '') ?? []).filter((b) => b.source === 'user');
    const { assessed } = await assessClaims(jira, claims, { today, settings, register, library, priorUser });

    // ---- save ----
    let saved = 0;
    for (let i = 0; i < assessed.length; i++) {
      const { claim: c, bindings, bundle, result } = assessed[i];
      const prev = rec.existingIdFor[i] ? existingById.get(rec.existingIdFor[i]!) : undefined;
      const record = toRecord(c, hashes[i], bundle, result, bindings, {
        id: prev?.id ?? deps.newId(),
        checkId,
        contentId: check.contentId,
        contentVersion: check.contentVersion,
        nowIso,
        prev,
      });
      if (prev) {
        await store.refreshClaim(record);
        if (prev.verdict !== record.verdict) {
          await store.insertEvent({ at: nowIso, kind: 'verdict_changed', claimId: record.id, contentId: check.contentId, detail: { claim: record.claimText, from: prev.verdict, to: record.verdict, trigger: 'check' }, actor: check.requestedBy });
        }
      } else await store.insertClaim(record);
      await store.replaceBindings(record.id, bindings);
      saved++;
    }
    if (rec.deleteIds.length) {
      await store.deleteBindingsFor(rec.deleteIds);
      await store.deleteClaims(rec.deleteIds);
    }

    const detail: CheckDoneDetail = { checkId, claims: saved, mode, basicReason, cap: basicReason === 'cap' ? settings.dailyCheckCap : null, truncatedAt: stored.truncatedAt };
    await store.finishCheck(checkId, { status: 'done', mode, error: null, model: mode === 'ai' ? settings.llmModel : null, tokensIn, tokensOut, finishedAt: nowIso });
    await store.insertEvent({ at: nowIso, kind: 'check_done', contentId: check.contentId, detail: { ...detail }, actor: check.requestedBy });
    return { status: 'done', claims: saved };
  } catch (e) {
    // Ids and a short reason only: never page text (brief 6.10).
    console.error('check failed', checkId, describeError(e));
    await store.finishCheck(checkId, { status: 'failed', mode: null, error: 'The check did not finish.', model: null, tokensIn: null, tokensOut: null, finishedAt: nowIso });
    return { status: 'failed' };
  }
}

/** Builds the stored row for a claim and its verdict. State, legal key and pinned comment of an existing row are kept by the data layer. */
export function toRecord(
  claim: Claim,
  hash: string,
  bundle: Bundle,
  result: VerifyResult,
  bindings: Binding[],
  o: { id: string; checkId: string; contentId: string; contentVersion: number | null; nowIso: string; prev?: ClaimRecord },
): ClaimRecord {
  const changed = !!o.prev && o.prev.verdict !== result.verdict;
  return {
    id: o.id,
    contentId: o.contentId,
    contentVersion: o.contentVersion,
    checkId: o.checkId,
    claimHash: hash,
    sentence: claim.sentence,
    claimText: claim.claimText,
    anchorText: claim.anchor?.anchorText ?? null,
    matchIndex: claim.anchor?.matchIndex ?? null,
    matchCount: claim.anchor?.matchCount ?? null,
    claimType: claim.type,
    subject: claim.subject,
    factsJson: JSON.stringify({ ...claim.facts, position: claim.start }),
    verdict: result.verdict,
    reason: result.reason,
    evidenceJson: packEvidence(annotateLines(result.evidenceLines, bundle), result.suggestion),
    rewrite: result.rewrite ?? null,
    // An approved claim keeps its approval even when a person's evidence pick replaced the library binding.
    libraryId: bindings.find((b) => b.refKind === 'library')?.refId ?? (o.prev?.state === 'approved' ? o.prev.libraryId : null),
    inlineCommentId: o.prev?.inlineCommentId ?? null,
    state: o.prev?.state ?? 'open',
    legalIssueKey: o.prev?.legalIssueKey ?? null,
    checkedAt: o.nowIso,
    verdictChangedAt: changed ? o.nowIso : o.prev?.verdictChangedAt ?? null,
  };
}

/** Queue consumer for `check-page` (manifest: check-worker). The event body carries only the check id. */
export async function checkWorkerHandler(event: { body?: { checkId?: string } }): Promise<void> {
  const checkId = event.body?.checkId;
  if (!checkId) return;
  const { realDeps } = await import('./wiring');
  const r = await runCheck(realDeps(), checkId, new Date().toISOString()); // the clock lives here, never in the engine
  console.log('check', checkId, r.status, r.claims ?? 0); // ids and counts only
}
