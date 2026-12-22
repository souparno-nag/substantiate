import { bindClaim, bundleFromBindings } from '../engine/bind';
import type { Pool } from '../engine/bind';
import { verify } from '../engine/verify';
import type { Binding, RegisterEntry } from '../engine/types';
import { annotateLines, packEvidence } from '../shared/panel';
import { NONE_BINDING } from '../shared/records';
import type { ClaimRecord } from '../shared/records';
import { buildCtx, buildPool, claimFromRecord, refreshAutoVersionBindings, sameBindings } from './evidence';
import type { Deps } from './ports';

// Re-verify (brief 10.5): load bindings, fetch Jira data in bulk (asApp), re-run verify, write what changed.
// No LLM. Used by Re-verify, Change evidence, evidence edits and the tripwires.

export interface Reverified {
  id: string;
  contentId: string;
  before: ClaimRecord['verdict'];
  after: ClaimRecord['verdict'];
  /** Verdict, reason, wording or evidence lines differ from what was stored. */
  changed: boolean;
  /** What a pinned comment quotes (verdict, reason, wording) differs: evidence dates alone don't count. */
  textChanged: boolean;
  /** The result as it is now. */
  reason: string;
  rewrite: string | null;
}

/**
 * The versions a page's claims are judged against: those of the projects its claims are bound to. A benchmark claim
 * compares with the current release even when it has no Jira item of its own, so the context has to come from the
 * whole page, not only from the claims being re-verified (as in the first check).
 */
function pageVersions(bindings: Binding[], pool: Pool) {
  const ids = (kind: Binding['refKind']) => new Set(bindings.filter((b) => b.refKind === kind).map((b) => b.refId));
  const issues = ids('jira_issue');
  const versions = ids('jira_version');
  const projects = new Set([...pool.items.filter((i) => issues.has(i.id)).map((i) => i.projectKey), ...pool.versions.filter((v) => versions.has(v.id)).map((v) => v.projectKey)]);
  return pool.versions.filter((v) => projects.has(v.projectKey));
}

export async function reverifyClaims(deps: Deps, claimIds: string[], nowIso: string, actor: string | null, trigger = 'reverify'): Promise<Reverified[]> {
  const { store, jira } = deps;
  const claims = await store.getClaims(Array.from(new Set(claimIds)));
  if (!claims.length) return [];
  // Every claim on the affected pages, for the context; only the requested ones are verified and written.
  const pages = Array.from(new Set(claims.map((c) => c.contentId)));
  const onPage = new Map<string, string[]>();
  for (const page of pages) onPage.set(page, (await store.listClaims(page)).map((c) => c.id));
  const bindings = await store.listBindingsFor(Array.from(new Set([...claims.map((c) => c.id), ...Array.from(onPage.values()).flat()])));
  const settings = await store.loadSettings();
  const register = await store.listEvidence();
  const library = await store.listApproved();
  const today = nowIso.slice(0, 10);

  const all: Binding[] = Array.from(bindings.values()).flat();
  const pool = await buildPool(jira, { items: [], bindings: all, register, library });
  const versionsFor = new Map(
    pages.map((page) => [page, pageVersions((onPage.get(page) ?? []).flatMap((id) => refreshAutoVersionBindings(bindings.get(id) ?? [], pool.items)), pool)]),
  );

  const out: Reverified[] = [];
  const onFile = new Set(register.map((e) => e.id));
  for (const rec of claims) {
    const stored = bindings.get(rec.id) ?? [];
    const { bindings: current, gone } = replaceMissingEvidence(rec, stored, onFile, register);
    const b = refreshAutoVersionBindings(current, pool.items);
    if (!sameBindings(stored, b)) await store.replaceBindings(rec.id, b);
    const bundle = bundleFromBindings(b, pool);
    const result = verify(claimFromRecord(rec), bundle, buildCtx(settings, today, versionsFor.get(rec.contentId) ?? [], rec.sentence));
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
      await store.insertEvent({ at: nowIso, kind: 'verdict_changed', claimId: rec.id, contentId: rec.contentId, detail: { claim: rec.claimText, from: rec.verdict, to: result.verdict, trigger: gone ? 'evidence' : trigger }, actor });
    }
    out.push({
      id: rec.id,
      contentId: rec.contentId,
      before: rec.verdict,
      after: result.verdict,
      changed,
      textChanged: verdictChanged || rec.reason !== result.reason || rec.rewrite !== rewrite,
      reason: result.reason,
      rewrite,
    });
  }
  return out;
}

/**
 * Register rows can be deleted without the claims that used them being told (Remove sample deletes its rows; Load
 * sample makes new ones with new ids). An automatic binding to a row that is gone is dropped and the register matched
 * again; a person's pick stays, and finds nothing. `gone` says the result may have changed because evidence was
 * deleted, not because anything in Jira or a date moved: such a change is logged, but no footer comment announces it.
 */
export function replaceMissingEvidence(rec: ClaimRecord, stored: Binding[], onFile: Set<string>, register: RegisterEntry[]): { bindings: Binding[]; gone: boolean } {
  const missing = (b: Binding) => b.refKind === 'evidence' && b.refId !== NONE_BINDING.refId && !onFile.has(b.refId);
  if (!stored.some(missing)) return { bindings: stored, gone: false };
  const kept = stored.filter((b) => !(missing(b) && b.source === 'auto'));
  if (kept.length === stored.length) return { bindings: stored, gone: true };
  const have = new Set(kept.map((b) => `${b.refKind}:${b.refId}`));
  const matched = bindClaim(claimFromRecord(rec), { register })
    .bindings.filter((b) => b.refKind === 'evidence' && !have.has(`evidence:${b.refId}`))
    .map((b): Binding => ({ ...b, source: 'auto' }));
  return { bindings: [...kept, ...matched], gone: true };
}
