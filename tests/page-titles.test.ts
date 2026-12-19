import { beforeEach, describe, expect, it, vi } from 'vitest';

// getPageTitles against a stand-in for @forge/api. Per the REST spec, GET /wiki/api/v2/pages?id=… returns only the
// pages that exist and that the user can view; ids that are gone are simply absent.
const requests: string[] = [];
let reply: { ok: boolean; status: number; body: unknown } = { ok: true, status: 200, body: { results: [] } };
vi.mock('@forge/api', () => ({
  default: { asUser: () => ({ requestConfluence: async (url: string) => (requests.push(url), { ok: reply.ok, status: reply.status, json: async () => reply.body }) }) },
  route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), ''),
}));

import { getPageTitles } from '../src/atlassian/confluence';

beforeEach(() => {
  requests.length = 0;
  reply = { ok: true, status: 200, body: { results: [] } };
});

describe('getPageTitles', () => {
  it('returns the pages that still exist and leaves out a deleted one without failing', async () => {
    reply.body = { results: [{ id: '100', title: 'Launch copy', _links: { webui: '/spaces/MD/pages/100' } }], _links: { base: 'https://x.atlassian.net/wiki' } };
    const out = await getPageTitles(['100', '999']);
    expect([...out.keys()]).toEqual(['100']);
    expect(out.get('100')).toEqual({ id: '100', title: 'Launch copy', url: 'https://x.atlassian.net/wiki/spaces/MD/pages/100' });
  });
  it('a failed request is an error, not an empty list (which would read as "nothing at risk")', async () => {
    reply = { ok: false, status: 400, body: {} };
    await expect(getPageTitles(['100'])).rejects.toMatchObject({ status: 400 });
  });
  it('never sends ids that are not page ids, and asks nothing for an empty list', async () => {
    await getPageTitles(['100', 'text', '']);
    expect(requests).toEqual(['/wiki/api/v2/pages?id=100&limit=100']);
    requests.length = 0;
    expect((await getPageTitles([])).size).toBe(0);
    expect(requests).toEqual([]);
  });
});
