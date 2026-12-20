import { bindClaim, bundleFromBindings } from '../engine/bind';
import { buildExtractionText, extractClaims } from '../engine/extract';
import { claimHash } from '../engine/hash';
import { reconcileClaims } from '../engine/reconcile';
import { verify } from '../engine/verify';
import type { Binding, Bundle, Claim, JiraItem } from '../engine/types';
import { describeError } from '../shared/errors';
import { annotateLines, packEvidence } from '../shared/panel';
import type { CheckDoneDetail, ClaimRecord, StoredFlat } from '../shared/records';
import { buildCtx, buildPool, refreshAutoVersionBindings } from './evidence';
import type { Deps } from './ports';

// The check-page consumer (brief 7.3 flow 1, asApp): extract → bind → verify → save. Page text is never logged.

export const startOfUtcDay = (nowIso: string): string => `${nowIso.slice(0, 10)}T00:00:00.000Z`;

export interface RunResult {
  status: 'done' | 'failed' | 'skipped';
  claims?: number;
}

export async function runCheck(deps: Deps, checkId: string, nowIso: string): Promise<RunResult> {
  const { store, jira, llm } = deps;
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

    // ---- extraction: AI unless the daily cap is reached or the model call fails (brief 10.2) ----
    let mode: 'ai' | 'basic' = 'ai';
    let basicReason: CheckDoneDetail['basicReason'] = null;
    let llmClaims: Awaited<ReturnType<typeof llm.extract>>['claims'] | undefined;
    let tokensIn: number | null = null;
    let tokensOut: number | null = null;
    const known = Array.from(new Set([...(await safe(() => jira.listEpicSubjects(settings.evidenceProjects), [])), ...register.map((e) => e.subject ?? '').filter(Boolean)])).slice(0, 60);

    if ((await store.countAiChecksSince(startOfUtcDay(nowIso))) >= settings.dailyCheckCap) {
      mode = 'basic';
      basicReason = 'cap';
    } else {
      try {
        const r = await llm.extract(buildExtractionText(stored.title, stored.flat, known), today, settings.llmModel);
        llmClaims = r.claims;
        tokensIn = r.tokensIn;
        tokensOut = r.tokensOut;
      } catch {
        mode = 'basic';
        basicReason = 'llm';
      }
    }
    const claims = extractClaims(stored.flat, { mode, today, llm: llmClaims, knownSubjects: known });
    const hashes = claims.map((c) => claimHash(c.claimText, c.type));

    // ---- continue the claims already on file for this page ----
    const existing = await store.listClaims(check.contentId);
    const rec = reconcileClaims(existing.map((e) => ({ id: e.id, claimHash: e.claimHash, matchIndex: e.matchIndex })), hashes);
    const existingById = new Map(existing.map((e) => [e.id, e]));
    const priorBindings = await store.listBindingsFor(existing.map((e) => e.id));

    // ---- bind (Jira candidates once per subject) ----
    const candidateCache = new Map<string, JiraItem[]>();
    const bound: Binding[][] = [];
    const candidates: JiraItem[] = [];
    for (let i = 0; i < claims.length; i++) {
      const c = claims[i];
      let jc: JiraItem[] = [];
      if (c.subject && (c.type === 'availability' || c.type === 'timing' || c.type === 'performance')) {
        const key = c.subject.toLowerCase();
        if (!candidateCache.has(key)) candidateCache.set(key, await jira.searchCandidates(c.subject, settings.evidenceProjects));
        jc = candidateCache.get(key)!;
        candidates.push(...jc);
      }
      const prior = (priorBindings.get(rec.existingIdFor[i] ?? '') ?? []).filter((b) => b.source === 'user');
      bound.push(bindClaim(c, { priorUserBindings: prior, library, jiraCandidates: jc, register }).bindings);
    }
    const pool = await buildPool(jira, { items: candidates, bindings: bound.flat(), register, library });

    // ---- verify and save ----
    let saved = 0;
    for (let i = 0; i < claims.length; i++) {
      const c = claims[i];
      bound[i] = refreshAutoVersionBindings(bound[i], pool.items);
      const bundle = bundleFromBindings(bound[i], pool);
      const result = verify(c, bundle, buildCtx(settings, today, pool.versions, c.sentence));
      const prev = rec.existingIdFor[i] ? existingById.get(rec.existingIdFor[i]!) : undefined;
      const record = toRecord(c, hashes[i], bundle, result, bound[i], {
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
      await store.replaceBindings(record.id, bound[i]);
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

async function safe<T>(f: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await f();
  } catch {
    return fallback;
  }
}

/** Builds the stored row for a claim and its verdict. State, legal key and pinned comment of an existing row are kept by the data layer. */
export function toRecord(
  claim: Claim,
  hash: string,
  bundle: Bundle,
  result: ReturnType<typeof verify>,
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
