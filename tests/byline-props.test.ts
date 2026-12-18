import { describe, expect, it } from 'vitest';
import { computeBylineProps } from '../src/resolvers/props';
import type { BylinePorts } from '../src/resolvers/props';
import type { CheckRecord, ClaimRecord } from '../src/shared/records';

const NOW = '2026-12-20T12:00:00.000Z';
const check = (o: Partial<CheckRecord> = {}): CheckRecord => ({
  id: 'c', contentId: '1', contentKind: 'page', contentVersion: 3, flatJson: null, status: 'done', mode: 'ai', error: null, requestedBy: null, ownerIds: null,
  model: null, tokensIn: null, tokensOut: null, startedAt: '2026-12-20T09:59:00.000Z', finishedAt: '2026-12-20T10:00:00.000Z', ...o,
});
const claim = (verdict: ClaimRecord['verdict'], state: ClaimRecord['state'] = 'open'): ClaimRecord => ({ verdict, state } as ClaimRecord);
const ports = (o: { latest?: CheckRecord | null; done?: CheckRecord | null; claims?: ClaimRecord[]; version?: number | null }): BylinePorts => ({
  latestCheck: async () => o.latest ?? null,
  latestDoneCheck: async () => o.done ?? null,
  listClaims: async () => o.claims ?? [],
  pageVersion: async () => o.version ?? null,
});

describe('computeBylineProps', () => {
  it('never checked', async () => expect((await computeBylineProps(ports({}), '1', NOW)).title).toBe('Check claims'));
  it('a check in flight', async () => {
    const t = await computeBylineProps(ports({ latest: check({ status: 'running', startedAt: '2026-12-20T11:59:00.000Z', finishedAt: null }) }), '1', NOW);
    expect(t.title).toBe('Checking claims…');
  });
  it('a lost check (running for ages) falls back to the last finished one', async () => {
    const lost = check({ id: 'x', status: 'running', startedAt: '2026-12-20T08:00:00.000Z', finishedAt: null });
    const t = await computeBylineProps(ports({ latest: lost, done: check(), claims: [claim('supported')], version: 3 }), '1', NOW);
    expect(t.title).toBe('Claims: all supported');
  });
  it('a failed latest check with an earlier good one shows the earlier one', async () => {
    const t = await computeBylineProps(ports({ latest: check({ status: 'failed' }), done: check(), claims: [claim('stale')], version: 3 }), '1', NOW);
    expect(t.title).toBe('Claims: 1 need attention');
  });
  it('counts open claims only, and reports not supported first', async () => {
    const claims = [claim('contradicted'), claim('no_evidence'), claim('contradicted', 'dismissed'), claim('stale'), claim('supported')];
    const t = await computeBylineProps(ports({ latest: check(), claims, version: 3 }), '1', NOW);
    expect(t.title).toBe('Claims: 2 not supported');
  });
  it('page changed when the page version moved on; unknown version does not say changed', async () => {
    expect((await computeBylineProps(ports({ latest: check(), claims: [claim('supported')], version: 4 }), '1', NOW)).title).toBe('Claims: page changed, check again');
    expect((await computeBylineProps(ports({ latest: check(), claims: [claim('supported')], version: null }), '1', NOW)).title).toBe('Claims: all supported');
  });
});
