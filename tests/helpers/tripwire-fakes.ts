import type { EventRecord } from '../../src/data/events';
import { runTripwire } from '../../src/jobs/tripwire';
import type { TripwireDeps } from '../../src/jobs/tripwire';
import { refsForEvent, sweepJobs } from '../../src/shared/tripwire';
import type { JiraEvent, TripwireJob } from '../../src/shared/tripwire';
import { makeFlow } from './flow-fakes';

export const OWNER = 'owner-1';

/** The tripwire consumer over the panel fakes: one event log with ids, a fake comment store and footer list. */
export function makeTripwire(o: Parameters<typeof makeFlow>[0] = {}) {
  const flow = makeFlow(o);
  const { f, env, page } = flow;
  const events: EventRecord[] = [];
  const insert = f.deps.store.insertEvent;
  f.deps.store.insertEvent = async (e) => {
    await insert(e);
    events.push({ id: `e${events.length + 1}`, at: e.at, kind: e.kind, claimId: e.claimId ?? null, contentId: e.contentId ?? null, detail: e.detail ?? null, actor: e.actor ?? null });
  };

  const footers: Array<{ pageId: string; adf: string }> = [];
  const pinned = new Map<string, { version: number; body: string }>();
  const touched: string[][] = [];
  const site = { pageFound: true, footerRefused: false, updates: 0 };

  const deps: TripwireDeps = {
    ...f.deps,
    tripwire: {
      claimIdsByRef: async (kind, id) => [...f.bindings.entries()].filter(([, b]) => b.some((x) => x.refKind === kind && x.refId === id)).map(([claim]) => claim),
      touchChecked: async (ids, at) => {
        touched.push(ids);
        for (const id of ids) f.claims.get(id)!.checkedAt = at;
      },
      listNoticeEvents: async (contentId, since) => events.filter((e) => e.contentId === contentId && e.at >= since && (e.kind === 'verdict_changed' || e.kind === 'comment_posted')),
      pagesWithChanges: async (since) => Array.from(new Set(events.filter((e) => e.kind === 'verdict_changed' && e.at >= since).map((e) => e.contentId!))),
      latestDoneCheck: flow.ports.store.latestDoneCheck,
      setInlineComment: flow.ports.store.setInlineComment,
    },
    confluence: {
      getPageOwner: async () => ({ found: site.pageFound, ownerId: page.ownerId }),
      createFooterComment: async (pageId, adf) => {
        if (site.footerRefused) return false;
        footers.push({ pageId, adf: JSON.stringify(adf) });
        return true;
      },
      getPinnedComment: async (id) => (pinned.has(id) ? { ...pinned.get(id)! } : null),
      updatePinnedComment: async (id, version, body) => {
        site.updates++;
        pinned.set(id, { version: version + 1, body });
        return true;
      },
    },
  };

  const run = (job: TripwireJob, at: string) => runTripwire(deps, job, at);
  /** A Jira event, as the trigger and consumer handle it. */
  const jira = (event: JiraEvent, at: string) => run({ kind: 'refs', refs: refsForEvent(event), trigger: 'jira' }, at);
  /** The five-minute sweep: every claim on file, then held-back comments. */
  const sweep = async (at: string) => {
    for (const job of sweepJobs([...f.claims.keys()], 'scheduled')) await run(job, at);
  };
  return { ...flow, deps, events, footers, pinned, touched, site, run, jira, sweep, env };
}

/** Smart Export's fix version moved from Acme 4.2 to 4.3. */
export const moveEvent: JiraEvent = {
  eventType: 'avi:jira:updated:issue',
  issue: { id: '20001' },
  changelog: { items: [{ field: 'Fix Version', fieldId: 'fixVersions', from: '10041', to: null }, { field: 'Fix Version', fieldId: 'fixVersions', from: null, to: '10042' }] },
};
export const doneEvent: JiraEvent = { eventType: 'avi:jira:updated:issue', issue: { id: '20001' }, changelog: { items: [{ field: 'status', fieldId: 'status', from: '3', to: '10001' }] } };
