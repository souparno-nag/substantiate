import { bindClaim, bundleFromBindings } from '../engine/bind';
import type { Pool } from '../engine/bind';
import { buildExtractionText, extractClaims } from '../engine/extract';
import type { Binding, Bundle, Claim, FlatDoc, JiraItem, LibraryEntry, RegisterEntry, VerifyResult } from '../engine/types';
import { verify } from '../engine/verify';
import type { CheckDoneDetail } from '../shared/records';
import type { Settings } from '../shared/settings';
import { buildCtx, buildPool, refreshAutoVersionBindings } from './evidence';
import type { JiraPort, LlmPort, Store } from './ports';

// The two halves of every check, shared by the page check (queue consumer, Jira asApp) and the text check (Rovo and
// MCP action, Jira asUser): find the claims, then bind and verify them. Nothing here writes to storage.

export const startOfUtcDay = (nowIso: string): string => `${nowIso.slice(0, 10)}T00:00:00.000Z`;

export interface FoundClaims {
  claims: Claim[];
  mode: 'ai' | 'basic';
  basicReason: CheckDoneDetail['basicReason'];
  tokensIn: number | null;
  tokensOut: number | null;
}

/** Extraction: AI unless the daily cap is reached or the model call fails or takes too long (brief 10.2). */
export async function findClaims(
  deps: { store: Pick<Store, 'countAiChecksSince'>; jira: Pick<JiraPort, 'listEpicSubjects'>; llm: LlmPort },
  i: { title: string; flat: FlatDoc; nowIso: string; settings: Settings; register: RegisterEntry[]; llmTimeoutMs?: number },
): Promise<FoundClaims> {
  const today = i.nowIso.slice(0, 10);
  const [epics, used] = await Promise.all([
    deps.jira.listEpicSubjects(i.settings.evidenceProjects).catch((): string[] => []),
    deps.store.countAiChecksSince(startOfUtcDay(i.nowIso)),
  ]);
  const known = Array.from(new Set([...epics, ...i.register.map((e) => e.subject ?? '').filter(Boolean)])).slice(0, 60);
  const basic = (basicReason: CheckDoneDetail['basicReason']): FoundClaims => ({
    claims: extractClaims(i.flat, { mode: 'basic', today, knownSubjects: known }), mode: 'basic', basicReason, tokensIn: null, tokensOut: null,
  });
  if (used >= i.settings.dailyCheckCap) return basic('cap');
  try {
    const r = await withTimeout(deps.llm.extract(buildExtractionText(i.title, i.flat, known), today, i.settings.llmModel), i.llmTimeoutMs);
    return { claims: extractClaims(i.flat, { mode: 'ai', today, llm: r.claims, knownSubjects: known }), mode: 'ai', basicReason: null, tokensIn: r.tokensIn, tokensOut: r.tokensOut };
  } catch {
    return basic('llm');
  }
}

/** Rejects when `p` takes longer than `ms`, so a slow call leaves time to answer another way. */
export async function withTimeout<T>(p: Promise<T>, ms?: number): Promise<T> {
  if (!ms) return p;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timed out')), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

export interface Assessed {
  claim: Claim;
  bindings: Binding[];
  bundle: Bundle;
  result: VerifyResult;
}

const SEARCHES_AT_ONCE = 5;

/** Binds (brief 10.3) and verifies (9.4) each claim, in order. `priorUser` gives bindings a person picked earlier. */
export async function assessClaims(
  jira: JiraPort,
  claims: Claim[],
  i: { today: string; settings: Settings; register: RegisterEntry[]; library: LibraryEntry[]; priorUser?: (index: number) => Binding[] },
): Promise<{ assessed: Assessed[]; pool: Pool }> {
  // Jira is searched once per subject.
  const subjectOf = (c: Claim) => (c.subject && (c.type === 'availability' || c.type === 'timing' || c.type === 'performance') ? c.subject : null);
  const subjects = new Map<string, string>();
  for (const c of claims) {
    const s = subjectOf(c);
    if (s && !subjects.has(s.toLowerCase())) subjects.set(s.toLowerCase(), s);
  }
  const found = new Map<string, JiraItem[]>();
  const todo = Array.from(subjects.entries());
  for (let k = 0; k < todo.length; k += SEARCHES_AT_ONCE) {
    await Promise.all(todo.slice(k, k + SEARCHES_AT_ONCE).map(async ([key, s]) => void found.set(key, await jira.searchCandidates(s, i.settings.evidenceProjects))));
  }

  const bound = claims.map((c, n) =>
    bindClaim(c, { priorUserBindings: i.priorUser?.(n) ?? [], library: i.library, jiraCandidates: found.get(subjectOf(c)?.toLowerCase() ?? '') ?? [], register: i.register }).bindings,
  );
  const pool = await buildPool(jira, { items: Array.from(found.values()).flat(), bindings: bound.flat(), register: i.register, library: i.library });
  const assessed = claims.map((claim, n): Assessed => {
    const bindings = refreshAutoVersionBindings(bound[n], pool.items);
    const bundle = bundleFromBindings(bindings, pool);
    return { claim, bindings, bundle, result: verify(claim, bundle, buildCtx(i.settings, i.today, pool.versions, claim.sentence)) };
  });
  return { assessed, pool };
}
