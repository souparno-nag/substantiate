import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFlow } from './helpers/flow-fakes';

// The exported handlers: what Forge calls. The user comes from the context and errors become JSON, except the one
// the platform needs to see to ask the person for access.

let flow = makeFlow();
let fail: Error | null = null;
const getPage = vi.fn();
vi.mock('../src/resolvers/byline', () => ({
  portsFor: () => ({
    ...flow.ports,
    confluence: {
      ...flow.ports.confluence,
      getPageMeta: async (id: string) => {
        getPage(id);
        if (fail) throw fail;
        return flow.ports.confluence.getPageMeta(id);
      },
    },
  }),
}));
vi.mock('../src/resolvers/ledger', () => ({ portsFor: () => ({ store: { listAtRisk: async () => Promise.reject(new Error('db')), listEvents: async () => [] } }) }));
vi.mock('../src/jobs/wiring', () => ({ realDeps: () => flow.f.deps }));
vi.mock('../src/atlassian/jira', () => ({ readsAsUser: {}, searchVersions: async () => [] }));
vi.mock('../src/data/checks', () => ({ insertCheck: async () => undefined }));

const { actGetPageClaims, actSendToLegal, actClaimsAtRisk } = await import('../src/actions');
const onPage = { context: { confluence: { contentId: '100' } } };

beforeEach(() => {
  flow = makeFlow();
  fail = null;
  getPage.mockClear();
});

describe('action handlers', () => {
  it('use the page in the invocation context and return JSON text', async () => {
    await flow.checked();
    const out = await actGetPageClaims(onPage, { accountId: 'user-1' });
    expect(typeof out).toBe('string');
    expect(getPage).toHaveBeenCalledWith('100');
    expect(JSON.parse(out)).toMatchObject({ summary: '3 not supported, 2 need attention, 2 supported', note: expect.stringMatching(/Automated check against evidence on file\. Not legal advice\.$/) });
  });

  it('take the user from the context, not from the inputs', async () => {
    await flow.checked();
    const id = flow.f.byText('Trusted by 500+ teams worldwide.').id;
    await actSendToLegal({ claimId: id, accountId: 'someone-else' } as never, { principal: { accountId: 'user-7' } });
    expect((flow.f.calls.events.at(-1) as { kind: string; actor?: string })).toMatchObject({ kind: 'sent_to_legal', actor: 'user-7' });
  });

  it('turn an error into a short JSON answer, and log no page text', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await flow.checked();
    await actGetPageClaims(onPage, {});
    const out = JSON.parse(await actClaimsAtRisk({}, {})); // its store fails
    expect(out.summary).toBe('That did not work. Try again in a moment.');
    expect(out.note).toContain('Not legal advice.');
    fail = new Error('Smart Export is available now on all plans.');
    await actGetPageClaims(onPage, {});
    expect(JSON.stringify([...err.mock.calls, ...log.mock.calls])).not.toContain('Smart Export');
    err.mockRestore();
    log.mockRestore();
  });

  it('let the consent request reach the platform', async () => {
    fail = Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(actGetPageClaims(onPage, {})).rejects.toThrow('Authentication Required');
  });
});
