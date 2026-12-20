import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderForge, texts, walk } from './helpers/render';
import { makeFlow } from './helpers/flow-fakes';
import { makeTripwire, moveEvent } from './helpers/tripwire-fakes';

// Page owners from the Teamwork Graph (M7). Errors, empty answers and slow answers all mean "unknown": the page's
// own owner is used, and the check goes ahead.

let answer: () => Promise<{ status: number; body: unknown }>;
const asked: Array<{ query: string; variables: unknown; operation: string }> = [];
vi.mock('@forge/api', () => ({
  default: {
    asUser: () => ({
      requestTeamworkGraph: async (query: string, variables: unknown, operation: string) => {
        asked.push({ query, variables, operation });
        const a = await answer();
        return { status: a.status, json: async () => a.body };
      },
    }),
    asApp: () => {
      throw new Error('The Teamwork Graph is asUser only');
    },
  },
}));
const { ownerIdsFrom, pageOwnerIds, OWNERS_TIMEOUT_MS } = await import('../src/atlassian/twg');
const owners = (...ids: unknown[]) => ({ confluencePageOwners: { edges: ids.map((id) => ({ node: { __typename: 'AtlassianUser', id } })) } });
const ari = (id: string) => `ari:cloud:identity::user/${id}`;

describe('page owners from the graph', () => {
  beforeEach(() => {
    asked.length = 0;
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('turns user ARIs into account ids, once each', () => {
    expect(ownerIdsFrom({ data: owners(ari('712020:ab-1'), ari('5b10'), ari('5b10')), errors: null })).toEqual(['712020:ab-1', '5b10']);
  });
  it.each([
    ['an error next to the data', { data: owners(ari('a')), errors: [{ message: 'x' }] }],
    ['no data', { data: null, errors: null }],
    ['no edges', { data: { confluencePageOwners: { edges: [] } }, errors: null }],
    ['nodes without a user id', { data: owners(undefined, 7, 'ari:cloud:jira:x:issue/1', ari('a,b'), ari('')), errors: null }],
    ['an unknown shape', { data: { confluencePageOwners: 'x' }, errors: null }],
  ])('treats %s as unknown', (_name, r) => {
    expect(ownerIdsFrom(r)).toEqual([]);
  });
  it('asks with the page ARI, and gives none when the request fails', async () => {
    answer = async () => ({ status: 200, body: { data: owners(ari('a')) } });
    expect(await pageOwnerIds('cloud-1', '100')).toEqual(['a']);
    expect(asked[0]).toMatchObject({ variables: { id: 'ari:cloud:confluence:cloud-1:page/100' }, operation: 'substantiate_pageOwners' });
    answer = async () => {
      throw new Error('500');
    };
    expect(await pageOwnerIds('cloud-1', '100')).toEqual([]);
    expect(await pageOwnerIds(null, '100')).toEqual([]);
    expect(asked).toHaveLength(2);
  });
  it('does not hold up a check when the graph hangs', async () => {
    vi.useFakeTimers();
    answer = () => new Promise(() => undefined);
    const p = pageOwnerIds('cloud-1', '100');
    await vi.advanceTimersByTimeAsync(OWNERS_TIMEOUT_MS + 1);
    expect(await p).toEqual([]);
  });
});

describe('owners on a check', () => {
  const start = async (graphOwners: string[], ownerId: string | null = 'owner-1') => {
    const { startCheck } = await import('../src/resolvers/flows');
    const t = makeFlow();
    t.env.graphOwners = graphOwners;
    t.page.ownerId = ownerId;
    expect(await startCheck(t.ports, '100', { accountId: 'user-1' })).toMatchObject({ ok: true });
    expect(t.log.enqueued).toHaveLength(1);
    return t.inserted[0].ownerIds;
  };
  it('are the graph owners, else the page owner, else unknown', async () => {
    expect(await start(['a', 'b'])).toBe('a,b');
    expect(await start([])).toBe('owner-1');
    expect(await start([], null)).toBeNull();
  });
  it('are mentioned in the footer comment', async () => {
    const t = makeTripwire();
    await t.checked();
    t.f.checks.get('check-1')!.ownerIds = 'graph-a,graph-b';
    t.f.setState('moved');
    await t.jira(moveEvent, '2026-12-20T10:00:00.000Z');
    expect(t.footers).toHaveLength(1);
    const mentioned = Array.from(t.footers[0].adf.matchAll(/"type":"mention","attrs":\{"id":"([^"]+)"/g), (m) => m[1]);
    expect(mentioned).toEqual(['graph-a', 'graph-b']);
  });
  it('all show in the At risk Owner column; none shows Unknown', async () => {
    const now = '2026-12-20T10:00:00.000Z';
    const row = { id: 'r', claimText: 'C', verdictLabel: 'Stale evidence', lozenge: 'moved', icon: 'clock', group: 'attention', state: 'open', legalIssueKey: null, page: { id: '1', title: 'P', url: null }, changedAt: now, evidence: 'E' };
    const doc = await renderForge(async () => (await import('../src/frontend/components/ledger/AtRisk')).AtRisk, {
      ledgerAtRisk: { ok: true, now, rows: [{ ...row, ownerId: 'a', ownerIds: ['a', 'b'] }, { ...row, id: 's', ownerId: null, ownerIds: [] }] },
    });
    const users: unknown[] = [];
    walk(doc, (n) => void (n.type === 'User' && users.push(n.props?.accountId)));
    expect(users).toEqual(['a', 'b']);
    expect(texts(doc)).toContain('Unknown');
  });
});
