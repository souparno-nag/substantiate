import { bundleFromBindings } from '../engine/bind';
import { verify } from '../engine/verify';
import type { Binding } from '../engine/types';
import { annotateLines, packEvidence } from '../shared/panel';
import type { ClaimRecord } from '../shared/records';
import { buildCtx, buildPool, claimFromRecord, refreshAutoVersionBindings, sameBindings } from './evidence';
import type { Deps } from './ports';

// Re-verify (brief 10.5): load bindings, fetch Jira data in bulk (asApp), re-run verify, write what changed.
// No LLM. Used by Re-verify, Change evidence, evidence edits and (M4) the tripwires.

export interface Reverified {
  id: string;
  before: ClaimRecord['verdict'];
  after: ClaimRecord['verdict'];
  /** Verdict, reason, wording or evidence lines differ from what was stored. */
  changed: boolean;
}

export async function reverifyClaims(deps: Deps, claimIds: string[], nowIso: string, actor: string | null, trigger = 'reverify'): Promise<Reverified[]> {
  const { store, jira } = deps;
  const claims = await store.getClaims(Array.from(new Set(claimIds)));
  if (!claims.length) return [];
  const bindings = await store.listBindingsFor(claims.map((c) => c.id));
  const settings = await store.loadSettings();
  const register = await store.listEvidence();
  const library = await store.listApproved();
  const today = nowIso.slice(0, 10);

  const all: Binding[] = claims.flatMap((c) => bindings.get(c.id) ?? []);
  const pool = await buildPool(jira, { items: [], bindings: all, register, library });

  const out: Reverified[] = [];
  for (const rec of claims) {
    const stored = bindings.get(rec.id) ?? [];
    const b = refreshAutoVersionBindings(stored, pool.items);
    if (!sameBindings(stored, b)) await store.replaceBindings(rec.id, b);
    const bundle = bundleFromBindings(b, pool);
    const result = verify(claimFromRecord(rec), bundle, buildCtx(settings, today, pool.versions, rec.sentence));
    const evidenceJson = packEvidence(annotateLines(result.evidenceLines, bundle), result.suggestion);
    const rewrite = result.rewrite ?? null;
    const verdictChanged = rec.verdict !== result.verdict;
    const changed = verdictChanged || rec.reason !== result.reason || rec.rewrite !== rewrite || rec.evidenceJson !== evidenceJson;
    if (changed) {
      await store.updateVerdict(rec.id, {
        verdict: result.verdict,
        reason: result.reason,
        evidenceJson,
        rewrite,
        checkedAt: nowIso,
        verdictChangedAt: verdictChanged ? nowIso : rec.verdictChangedAt,
      });
    }
    if (verdictChanged) {
      await store.insertEvent({ at: nowIso, kind: 'verdict_changed', claimId: rec.id, contentId: rec.contentId, detail: { claim: rec.claimText, from: rec.verdict, to: result.verdict, trigger }, actor });
    }
    out.push({ id: rec.id, before: rec.verdict, after: result.verdict, changed });
  }
  return out;
}
