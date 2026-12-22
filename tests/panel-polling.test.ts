import { describe, expect, it } from 'vitest';
import { fire, invoked, lastDoc, renderForge, texts } from './helpers/render';
import { makeFlow } from './helpers/flow-fakes';
import * as flows from '../src/resolvers/flows';
import { runCheck } from '../src/jobs/checkWorker';
import { NOW } from './helpers/fakes';
import { POLL_MAX_FAILURES, POLL_MS, pollDelay } from '../src/shared/panel';

// On the site the first check of a page stayed on "Reading the page…" although the check was done: getCheck answered
// without `ok`, so the panel never read the status, and setInterval kept calling about twice a second.

describe('getCheck answer', () => {
  it('carries ok, like every resolver answer the panel reads', async () => {
    const t = makeFlow();
    await t.checked();
    expect(await flows.checkStatus(t.ports, 'check-1')).toMatchObject({ ok: true, status: 'done' });
    expect(await flows.checkStatus(t.ports, 'nope')).toEqual({ ok: false, error: 'This claim is no longer on file. Check the page again.' });
  });
});

describe('poll timing', () => {
  it('never polls faster than every 1.5 s, slows down on long checks, and backs off after errors', () => {
    const delays = Array.from({ length: 60 }, (_, i) => pollDelay(i));
    expect(Math.min(...delays)).toBe(POLL_MS);
    expect(delays.slice(0, 10).every((d) => d === POLL_MS)).toBe(true);
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeGreaterThanOrEqual(delays[i - 1]);
    expect(Math.max(...delays)).toBe(5000);
    expect(pollDelay(0, 1)).toBe(3000);
    expect(pollDelay(0, 3)).toBe(10_000);
    expect(pollDelay(0, 9)).toBe(10_000);
    // 90 s of polling stays far below Forge's limit of 300 calls a minute per user
    let calls = 0;
    for (let t = 0; t <= 90_000; calls++) t += pollDelay(calls);
    expect(calls).toBeLessThan(40);
    expect(POLL_MAX_FAILURES).toBeGreaterThan(1);
  });
});

describe('the panel during a first check', () => {
  it('shows the results as soon as the check is done, and stops polling', async () => {
    const t = makeFlow();
    let polls = 0;
    // The real resolver logic over the fakes: startCheck queues a check, the worker finishes it after the first poll.
    await renderForge(async () => (await import('../src/frontend/components/Panel')).Panel, {
      getPanel: () => flows.loadPanel(t.ports, '100'),
      startCheck: () => ({ ok: true, checkId: t.f.addCheck(), reverified: false }),
      getCheck: async (p: { checkId: string }) => {
        if (++polls === 2) await runCheck(t.f.deps, p.checkId, NOW);
        return flows.checkStatus(t.ports, p.checkId);
      },
    });
    expect(texts(lastDoc())).toContain('Check claims');
    await fire('Button', 'onClick');
    expect(texts(lastDoc())).toContain('Reading the page…');
    expect(texts(await waitFor(() => polls >= 2, 5000))).toEqual(expect.arrayContaining(['Smart Export is available now on all plans.']));
    await new Promise((r) => setTimeout(r, POLL_MS + 300));
    expect(invoked().filter((n) => n === 'getCheck')).toHaveLength(2); // and no more polling once done
  }, 10_000);
});

/** Waits (in real time) until `ready()`, then lets the panel render. */
async function waitFor(ready: () => boolean, ms: number) {
  const end = Date.now() + ms;
  while (!ready() && Date.now() < end) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 200));
  return lastDoc();
}
