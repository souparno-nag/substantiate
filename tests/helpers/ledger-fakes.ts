import type { LedgerPorts } from '../../src/resolvers/ledgerFlows';
import type { EventRecord } from '../../src/data/events';
import type { StoredEvidenceEntry } from '../../src/data/evidence';
import { makeFlow } from './flow-fakes';
import type { TripwireJob } from '../../src/shared/tripwire';

/** LedgerPorts over the same in-memory data as the panel fakes. */
export function makeLedger(o: Parameters<typeof makeFlow>[0] & { oneEventLog?: boolean } = {}) {
  const flow = makeFlow(o);
  const { f, env, page } = flow;
  const saved: Array<Record<string, string>> = [];
  const jobs: TripwireJob[] = [];
  const events: EventRecord[] = [];
  let entry = 0;

  // On the site the check, re-verify and the ledger all write to one events table. `oneEventLog` does the same here.
  if (o.oneEventLog) {
    const fromDeps = f.deps.store.insertEvent;
    f.deps.store.insertEvent = async (e) => {
      await fromDeps(e);
      events.push({ id: `e${events.length + 1}`, at: e.at, kind: e.kind, claimId: e.claimId ?? null, contentId: e.contentId ?? null, detail: e.detail ?? null, actor: e.actor ?? null });
    };
  }

  const ports: LedgerPorts = {
    now: () => env.now,
    enqueueTripwires: async (j) => void jobs.push(...j),
    store: {
      listTripwireClaimIds: async () => [...f.claims.keys()],
      getCheckTimes: async (ids) => new Map(ids.map((i) => [i, f.checks.get(i)?.finishedAt ?? null])),
      listAtRisk: async () => [...f.claims.values()].filter((c) => c.verdict !== 'supported' && c.state !== 'fixed' && c.state !== 'dismissed').map((c) => ({ ...c })),
      getCheckOwners: async (ids) => new Map(ids.map((i) => [i, f.checks.get(i)?.ownerIds ?? null])),
      listLibrary: async () => f.env.library,
      listClaimsByLibraryIds: async (ids) => [...f.claims.values()].filter((c) => c.libraryId && ids.includes(c.libraryId)).map((c) => ({ ...c })),
      listEvidence: async () => f.env.register.map((e): StoredEvidenceEntry => ({ ...e, confluencePageId: null })),
      insertEvidence: async (e) => {
        const id = `new-ev-${++entry}`;
        f.env.register = [...f.env.register, toEntry(id, e)];
        return id;
      },
      updateEvidence: async (id, e) => {
        f.env.register = f.env.register.map((x) => (x.id === id ? toEntry(id, e) : x));
        return true;
      },
      listClaimsForRematch: async () => [...f.claims.values()].filter((c) => c.state !== 'fixed').map((c) => ({ ...c })),
      listBindingsFor: f.deps.store.listBindingsFor,
      replaceBindings: f.deps.store.replaceBindings,
      deleteEvidence: async (id) => {
        const before = f.env.register.length;
        f.env.register = f.env.register.filter((x) => x.id !== id);
        return f.env.register.length < before;
      },
      claimIdsByRef: async (kind, refId) => [...f.bindings.entries()].filter(([, b]) => b.some((x) => x.refKind === kind && x.refId === refId)).map(([id]) => id),
      listEvents: async () => [...events].sort((a, b) => b.at.localeCompare(a.at)),
      insertEvent: async (e) => void events.push({ id: `e${events.length + 1}`, at: e.at, kind: e.kind, claimId: e.claimId ?? null, contentId: e.contentId ?? null, detail: e.detail ?? null, actor: e.actor ?? null }),
      loadSettings: f.deps.store.loadSettings,
      saveSettings: async (rows) => {
        saved.push(rows);
        Object.assign(f.env.settings, rows);
      },
    },
    confluence: { getPageTitles: async (ids) => new Map(ids.filter((i) => i === page.id && env.pageVisible).map((i) => [i, { id: i, title: page.title, url: page.url }])) },
    jira: {
      visibleIssueIds: flow.ports.jira.visibleIssueIds,
      visibleProjectKeys: flow.ports.jira.visibleProjectKeys,
      listAllProjects: async () => [{ key: 'ACME', name: 'Acme' }],
    },
    reverify: flow.ports.reverify,
  };

  return { ...flow, ledger: ports, saved, events, jobs };
}

function toEntry(id: string, e: Parameters<LedgerPorts['store']['insertEvidence']>[0]) {
  return {
    id, kind: e.kind, claimType: e.claimType, title: e.title, subject: e.subject ?? null, standard: e.standard ?? null, valueNum: e.valueNum ?? null,
    valueUnit: e.valueUnit ?? null, valueText: e.valueText ?? null, versionTested: e.versionTested ?? null, asOf: e.asOf ?? null, validUntil: e.validUntil ?? null,
    flags: e.flags ?? [], sourceUrl: e.sourceUrl ?? null,
  };
}
