import { runCheck } from '../../src/jobs/checkWorker';
import * as flows from '../../src/resolvers/flows';
import type { LegalPorts } from '../../src/resolvers/legalFlows';
import { NOW } from './fakes';
import { makeFlow } from './flow-fakes';

export const REVIEWER = { accountId: 'legal-1' };

/** LegalPorts over the panel fakes: the fake library, a comment log and a fake Done transition. */
export function makeLegal(o: Parameters<typeof makeFlow>[0] = {}) {
  const flow = makeFlow(o);
  const { f, env, page } = flow;
  const comments: Array<{ key: string; adf: string }> = [];
  const moved: string[] = [];
  const jira = { cannotComment: false, noDone: false };
  let n = 0;

  const legal: LegalPorts = {
    now: () => env.now,
    newId: () => `lib-${++n}`,
    store: {
      listWithLegal: async () => [...f.claims.values()].filter((c) => c.state === 'with_legal').map((c) => ({ ...c })),
      getClaim: flow.ports.store.getClaim,
      decideClaim: async (id, state, libraryId) => {
        const c = f.claims.get(id)!;
        if (c.state !== 'with_legal') return false;
        Object.assign(c, { state, libraryId });
        return true;
      },
      setState: (id, state) => flow.ports.store.setState(id, state),
      reopenClaim: async (id) => void Object.assign(f.claims.get(id)!, { state: 'open', legalIssueKey: null, libraryId: null }),
      listBindingsFor: f.deps.store.listBindingsFor,
      replaceBindings: f.deps.store.replaceBindings,
      insertApproval: async (a) => void f.env.library.push({ ...a, status: 'approved' }),
      getLibraryByIds: flow.ports.store.getLibraryByIds,
      retireApproval: async (id) => {
        const e = f.env.library.find((l) => l.id === id);
        if (!e || e.status !== 'approved') return false;
        e.status = 'retired';
        return true;
      },
      claimsApprovedBy: async (entry) =>
        [...f.claims.values()]
          .filter((c) => c.libraryId === entry.id || (c.legalIssueKey === entry.legalIssueKey && (c.state === 'approved' || c.state === 'approved_rewrite')))
          .map((c) => ({ ...c })),
      insertEvent: f.deps.store.insertEvent,
    },
    confluence: {
      getPageMeta: flow.ports.confluence.getPageMeta,
      getPageTitles: async (ids) => new Map(ids.filter((i) => i === page.id && env.pageVisible).map((i) => [i, { id: i, title: page.title, url: page.url }])),
    },
    jira: {
      visibleIssueIds: flow.ports.jira.visibleIssueIds,
      visibleProjectKeys: flow.ports.jira.visibleProjectKeys,
      issueUrls: async (keys) => new Map(keys.map((k) => [k, `https://x.atlassian.net/browse/${k}`])),
      addComment: async (key, adf) => {
        if (jira.cannotComment) throw new Error('403');
        comments.push({ key, adf: JSON.stringify(adf) });
      },
      moveToDone: async (key) => {
        if (jira.noDone) return false;
        moved.push(key);
        return true;
      },
    },
    reverify: flow.ports.reverify,
  };

  const card = async (id: string) => {
    const r = await flows.loadPanel(flow.ports, page.id);
    if (!r.ok) throw new Error(r.error);
    return [...r.panel.cards, ...r.panel.resolved].find((c) => c.id === id)!;
  };
  /** Checks, then sends one claim to legal. Returns it. */
  const sent = async (claimText: string) => {
    const claim = f.byText(claimText);
    await flows.sendToLegal(flow.ports, claim.id, '', { accountId: 'writer-1' });
    return claim;
  };
  /** A later extraction of the page as it is now. */
  const checkAgain = async () => {
    await runCheck(f.deps, f.addCheck({ adf: page.adf, contentVersion: page.version, startedAt: NOW }), env.now);
  };
  return { ...flow, legal, comments, moved, jiraSays: jira, card, sent, checkAgain };
}
