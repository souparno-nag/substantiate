import { describe, expect, it, vi } from 'vitest';

// The thin adapters around the queue and the page lookup.

const pushed: Array<Array<Record<string, unknown>>> = [];
vi.mock('@forge/events', () => ({
  Queue: class {
    async push(events: Array<Record<string, unknown>>) {
      pushed.push(events);
    }
  },
}));
let page: { status: number; body: unknown } = { status: 200, body: {} };
vi.mock('@forge/api', () => {
  const request = async () => ({ ok: page.status < 300, status: page.status, json: async () => page.body, text: async () => '' });
  return { default: { asApp: () => ({ requestConfluence: request }), asUser: () => ({ requestConfluence: request }) }, route: () => '' };
});

// The real ports need the Forge runtime; the sweep only reads claim ids and pushes jobs.
vi.mock('../src/jobs/wiring', () => ({ tripwireDeps: () => ({}) }));
let bound: string[] = [];
vi.mock('../src/data/claims', () => ({ listTripwireClaimIds: async () => bound }));

const { enqueueTripwires, SETTLE_SECONDS } = await import('../src/jobs/queue');
const { tripwireSweep } = await import('../src/jobs/triggers');
const { getPageOwner } = await import('../src/atlassian/confluence');

describe('the reverify queue', () => {
  it('serialises every job and lets a Jira edit settle first', async () => {
    await enqueueTripwires([{ kind: 'refs', refs: [{ kind: 'jira_issue', id: '1' }], trigger: 'jira' }, { kind: 'notices' }]);
    expect(pushed.at(-1)).toEqual([
      expect.objectContaining({ concurrency: { key: 'substantiate-reverify', limit: 1 }, delayInSeconds: SETTLE_SECONDS }),
      { body: { job: { kind: 'notices' } }, concurrency: { key: 'substantiate-reverify', limit: 1 } },
    ]);
  });

  it('pushes at most 50 events at a time', async () => {
    pushed.length = 0;
    await enqueueTripwires(Array.from({ length: 120 }, () => ({ kind: 'notices' as const })));
    expect(pushed.map((p) => p.length)).toEqual([50, 50, 20]);
  });
});

describe('the page a footer comment goes to', () => {
  it('a current page gives its owner; a trashed or hidden one is left alone', async () => {
    page = { status: 200, body: { status: 'current', ownerId: 'o1' } };
    expect(await getPageOwner('1')).toEqual({ found: true, ownerId: 'o1' });
    page = { status: 200, body: { status: 'trashed', ownerId: 'o1' } };
    expect(await getPageOwner('1')).toEqual({ found: false, ownerId: null });
    page = { status: 404, body: {} };
    expect(await getPageOwner('1')).toEqual({ found: false, ownerId: null });
    page = { status: 500, body: {} };
    await expect(getPageOwner('1')).rejects.toThrow('500');
  });
});

describe('the five-minute sweep', () => {
  it('queues every bound claim, and does nothing when there is none', async () => {
    pushed.length = 0;
    bound = [];
    await tripwireSweep();
    expect(pushed).toEqual([]);
    bound = ['a', 'b'];
    await tripwireSweep();
    expect(pushed.flat().map((e) => e.body)).toEqual([{ job: { kind: 'claims', claimIds: ['a', 'b'], trigger: 'scheduled', actor: null } }, { job: { kind: 'notices' } }]);
  });
});
