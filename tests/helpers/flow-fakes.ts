import acmePage from '../fixtures/acme-page.json';
import { acmeState } from '../fixtures/bundles';
import { reverifyClaims } from '../../src/jobs/reverify';
import { runCheck } from '../../src/jobs/checkWorker';
import type { FlowPorts } from '../../src/resolvers/flows';
import type { CheckDoneDetail, CheckRecord } from '../../src/shared/records';
import { makeFakes, NOW } from './fakes';

type Fakes = ReturnType<typeof makeFakes>;

export interface PageState {
  id: string;
  title: string;
  version: number;
  ownerId: string | null;
  adf: unknown;
  url: string;
}

/** FlowPorts over the in-memory fakes, with a fake Confluence page and Jira visibility rules. */
export function makeFlow(o: Parameters<typeof makeFakes>[0] & { legalProject?: string } = {}) {
  const f = makeFakes({ ...o, settings: { legal_project_key: o.legalProject ?? 'LEG', ...(o.settings ?? {}) } });
  const page: PageState = { id: '100', title: 'Acme Notes launch copy (sample)', version: 3, ownerId: 'owner-1', adf: JSON.parse(JSON.stringify(acmePage)), url: 'https://x.atlassian.net/wiki/spaces/MD/pages/100' };
  const log = {
    updatePage: 0, deletedComments: [] as string[], createdComments: [] as Array<{ anchorText: string; body: string }>, enqueued: [] as string[],
    legal: [] as Array<{ project: string; summary: string; description: unknown; label: string }>, reverify: [] as string[][], conflicts: 0,
  };
  const env = {
    pageVisible: true,
    hiddenIssues: new Set<string>(),
    hiddenProjects: new Set<string>(),
    conflictsToThrow: 0,
    pinResult: 'cm-1',
    pinBumpsVersion: false,
    legalFails: false,
    now: NOW,
    updateStatus: 200,
    /** What the Teamwork Graph says; empty means unknown. */
    graphOwners: [] as string[],
  };
  const details = new Map<string, CheckDoneDetail>();
  const inserted: CheckRecord[] = [];

  const ports: FlowPorts = {
    now: () => env.now,
    newId: () => `new-${inserted.length + 1}`,
    store: {
      getClaim: async (id) => (f.claims.get(id) ? { ...f.claims.get(id)! } : null),
      listClaims: (c) => f.deps.store.listClaims(c),
      setState: async (id, state, key) => {
        const c = f.claims.get(id)!;
        c.state = state;
        if (key !== undefined) c.legalIssueKey = key;
      },
      setInlineComment: async (id, v) => void (f.claims.get(id)!.inlineCommentId = v),
      setContentVersion: async (contentId, v) => void [...f.claims.values()].filter((c) => c.contentId === contentId).forEach((c) => (c.contentVersion = v)),
      insertEvent: f.deps.store.insertEvent,
      latestCheck: async (contentId) => [...f.checks.values(), ...inserted].filter((c) => c.contentId === contentId).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null,
      latestDoneCheck: async (contentId) => [...f.checks.values()].filter((c) => c.contentId === contentId && c.status === 'done').sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null,
      getCheck: async (id) => f.checks.get(id) ?? inserted.find((c) => c.id === id) ?? null,
      insertCheck: async (c) => {
        const rec: CheckRecord = { ...c, status: 'queued', mode: null, error: null, model: null, tokensIn: null, tokensOut: null, finishedAt: null };
        inserted.push(rec);
      },
      setCheckVersion: async (id, v) => void (f.checks.get(id)!.contentVersion = v),
      checkDoneDetail: async (_c, checkId) => details.get(checkId) ?? null,
      replaceBindings: f.deps.store.replaceBindings,
      listBindingsFor: f.deps.store.listBindingsFor,
      getEvidenceByIds: async (ids) => f.env.register.filter((e) => ids.includes(e.id)),
      listEvidence: f.deps.store.listEvidence,
      getLibraryByIds: async (ids) => f.env.library.filter((l) => ids.includes(l.id)),
      getLibraryByLegalKeys: async (keys) => f.env.library.filter((l) => l.status === 'approved' && keys.includes(l.legalIssueKey ?? '')),
      listDecisions: async (claimId) =>
        f.calls.events
          .filter((e) => e.claimId === claimId && (e.kind === 'approved' || e.kind === 'rejected'))
          .map((e, i) => ({ id: `d${i}`, at: NOW, kind: e.kind as 'approved', claimId, contentId: null, detail: e.detail ?? null, actor: null }))
          .reverse(),
      loadSettings: f.deps.store.loadSettings,
    },
    confluence: {
      getPage: async (id) => {
        if (!env.pageVisible || id !== page.id) throw new Error('403');
        return { id: page.id, title: page.title, version: page.version, ownerId: page.ownerId, adf: JSON.parse(JSON.stringify(page.adf)), url: page.url };
      },
      getPageMeta: async (id) => (env.pageVisible && id === page.id ? { id: page.id, title: page.title, version: page.version, url: page.url } : null),
      updatePage: async (p, adf) => {
        log.updatePage++;
        if (env.conflictsToThrow > 0) {
          env.conflictsToThrow--;
          log.conflicts++;
          page.version += 1; // someone else saved meanwhile
          return { ok: false, status: 409, version: null };
        }
        if (env.updateStatus !== 200) return { ok: false, status: env.updateStatus, version: null };
        if (p.version !== page.version) return { ok: false, status: 409, version: null };
        page.adf = adf;
        page.version += 1;
        return { ok: true, status: 200, version: page.version };
      },
      createPinnedComment: async (_p, anchor, body) => {
        log.createdComments.push({ anchorText: anchor.anchorText, body });
        if (env.pinBumpsVersion) page.version += 1;
        return env.pinResult;
      },
      deletePinnedComment: async (id) => void log.deletedComments.push(id),
    },
    jira: {
      visibleIssueIds: async (ids) => new Set(ids.filter((i) => !env.hiddenIssues.has(i))),
      visibleProjectKeys: async (keys) => new Set(keys.filter((k) => !env.hiddenProjects.has(k))),
      visibleVersionIds: async (ids) => new Set(ids.filter((i) => acmeState('initial').versions.some((v) => v.id === i))),
      searchPicker: async (q) => [{ kind: 'issue', id: '20001', label: `ACME-1 ${q}`, hint: 'Epic', projectKey: 'ACME' }],
      createLegalIssue: async (project, summary, description, label) => {
        if (env.legalFails) throw new Error('400');
        log.legal.push({ project, summary, description, label });
        return { id: '9001', key: 'LEG-1', url: 'https://x.atlassian.net/browse/LEG-1' };
      },
    },
    graph: { pageOwners: async () => env.graphOwners },
    reverify: async (ids, actor) => {
      log.reverify.push(ids);
      return reverifyClaims(f.deps, ids, env.now, actor);
    },
    enqueueCheck: async (id) => void log.enqueued.push(id),
  };

  /** Runs a full check on the Acme page so there are claims on file (page version 3). */
  const checked = async () => {
    await runCheck(f.deps, f.addCheck(), NOW);
    const done = f.checks.get('check-1')!;
    details.set(done.id, { checkId: done.id, claims: 7, mode: 'basic', basicReason: 'llm', cap: null, truncatedAt: null });
  };
  return { f, ports, page, log, env, inserted, details, checked };
}
