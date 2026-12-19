import { flattenAdf } from '../../src/engine/adf';
import type { Binding, JiraItem, JiraVersion, LibraryEntry, RegisterEntry } from '../../src/engine/types';
import type { Deps, JiraPort, LlmPort, Store } from '../../src/jobs/ports';
import type { CheckRecord, ClaimRecord, StoredFlat } from '../../src/shared/records';
import { parseSettings } from '../../src/shared/settings';
import type { Settings } from '../../src/shared/settings';
import { acmeState } from '../fixtures/bundles';
import type { State } from '../fixtures/bundles';
import { searchJira } from './pipeline';
import acmePage from '../fixtures/acme-page.json';

export const NOW = '2026-12-20T09:00:00.000Z';

export interface Calls {
  updateVerdict: number;
  refreshClaim: number;
  insertClaim: number;
  llm: number;
  events: Array<{ kind: string; claimId?: string | null; detail?: Record<string, unknown> | null }>;
  finish: Array<Parameters<Store['finishCheck']>[1]>;
}

/** An in-memory store with the same behaviour as the data layer (refresh keeps state, legal key and pinned comment). */
export function makeFakes(opts: { state?: State; settings?: Record<string, string>; llm?: LlmPort['extract']; library?: LibraryEntry[]; aiChecksToday?: number } = {}) {
  let state: State = opts.state ?? 'initial';
  const checks = new Map<string, CheckRecord>();
  const claims = new Map<string, ClaimRecord>();
  const bindings = new Map<string, Binding[]>();
  const calls: Calls = { updateVerdict: 0, refreshClaim: 0, insertClaim: 0, llm: 0, events: [], finish: [] };
  const env = {
    register: acmeState('initial').register as RegisterEntry[], library: opts.library ?? ([] as LibraryEntry[]), aiChecksToday: opts.aiChecksToday ?? 0, settings: { ...(opts.settings ?? {}) },
    /** Edits made in Jira's release page, by version id (a new date, a release). */
    versionPatch: {} as Record<string, Partial<JiraVersion>>,
  };
  let n = 0;

  const store: Store = {
    getCheck: async (id) => checks.get(id) ?? null,
    markRunning: async (id) => void (checks.get(id)!.status = 'running'),
    finishCheck: async (id, f) => {
      calls.finish.push(f);
      Object.assign(checks.get(id)!, { status: f.status, mode: f.mode, error: f.error, model: f.model, tokensIn: f.tokensIn, tokensOut: f.tokensOut, finishedAt: f.finishedAt, flatJson: null });
    },
    countAiChecksSince: async () => env.aiChecksToday,
    listClaims: async (contentId) => [...claims.values()].filter((c) => c.contentId === contentId).map((c) => ({ ...c })),
    getClaims: async (ids) => ids.map((i) => claims.get(i)).filter((c): c is ClaimRecord => !!c).map((c) => ({ ...c })),
    insertClaim: async (c) => {
      calls.insertClaim++;
      claims.set(c.id, { ...c });
    },
    refreshClaim: async (c) => {
      calls.refreshClaim++;
      const old = claims.get(c.id)!;
      claims.set(c.id, { ...c, state: old.state, legalIssueKey: old.legalIssueKey, inlineCommentId: old.inlineCommentId });
    },
    updateVerdict: async (id, u) => {
      calls.updateVerdict++;
      Object.assign(claims.get(id)!, u);
    },
    deleteClaims: async (ids) => ids.forEach((i) => claims.delete(i)),
    listBindingsFor: async (ids) => new Map(ids.map((i) => [i, bindings.get(i) ?? []])),
    replaceBindings: async (id, b) => void bindings.set(id, b),
    deleteBindingsFor: async (ids) => ids.forEach((i) => bindings.delete(i)),
    insertEvent: async (e) => void calls.events.push(e),
    listEvidence: async () => env.register,
    listApproved: async () => env.library.filter((l) => l.status === 'approved'),
    loadSettings: async (): Promise<Settings> => parseSettings(env.settings),
  };

  const pool = () => {
    const p = acmeState(state);
    return { ...p, versions: p.versions.map((v) => ({ ...v, ...env.versionPatch[v.id] })) };
  };
  const jira: JiraPort = {
    searchCandidates: async (subject) => searchJira(subject, pool().items),
    listEpicSubjects: async () => ['Smart Export', 'Audit Log'],
    getItems: async (ids) => pool().items.filter((i: JiraItem) => ids.includes(i.id)),
    getProjectVersions: async (keys) => pool().versions.filter((v: JiraVersion) => keys.includes(v.projectKey)),
    getVersionsByIds: async (ids) => pool().versions.filter((v: JiraVersion) => ids.includes(v.id)),
  };
  const llm: LlmPort = {
    extract: async (text, today, model) => {
      calls.llm++;
      if (!opts.llm) throw new Error('LLM not available');
      return opts.llm(text, today, model);
    },
  };
  const deps: Deps = { store, jira, llm, newId: () => `claim-${++n}` };

  const addCheck = (o: Partial<CheckRecord> & { adf?: unknown; truncatedAt?: number | null } = {}): string => {
    const id = `check-${checks.size + 1}`;
    const stored: StoredFlat = { title: 'Acme Notes launch copy (sample)', flat: flattenAdf(o.adf ?? acmePage), truncatedAt: o.truncatedAt ?? null };
    checks.set(id, {
      id, contentId: '100', contentKind: 'page', contentVersion: 3, flatJson: JSON.stringify(stored), status: 'queued', mode: null, error: null,
      requestedBy: 'user-1', ownerIds: null, model: null, tokensIn: null, tokensOut: null, startedAt: NOW, finishedAt: null, ...o,
    });
    return id;
  };

  return {
    deps, calls, env, checks, claims, bindings, addCheck,
    setState: (s: State) => void (state = s),
    byText: (t: string) => [...claims.values()].find((c) => c.claimText === t)!,
  };
}
