import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import llmMock from './fixtures/llm-acme-mock.json';
import spike2 from './fixtures/llm-spike2.json';
import { makeFakes, NOW } from './helpers/fakes';
import { runPipeline } from './helpers/pipeline';
import { parseLlmArguments } from '../src/engine/extract';
import { runCheck } from '../src/jobs/checkWorker';
import { NONE_BINDING } from '../src/shared/records';
import { parseEvidence } from '../src/shared/panel';

const mock = parseLlmArguments(llmMock.arguments);
const TEXTS = runPipeline(acmePage, 'initial', 'basic').map((r) => r.claim.claimText);

const aiFake = (extra = {}) => makeFakes({ llm: async () => ({ claims: mock, tokensIn: 1268, tokensOut: 478 }), ...extra });

describe('runCheck: the §20.4 initial verdicts through the worker', () => {
  for (const [name, mk, mode] of [
    ['basic path (no model)', () => makeFakes(), 'basic'],
    ['AI path (mocked report_claims)', aiFake, 'ai'],
  ] as const) {
    it(`${name}: seven claims, verdict, reason and wording equal the engine's golden pipeline`, async () => {
      const f = mk();
      const id = f.addCheck();
      const r = await runCheck(f.deps, id, NOW);
      expect(r).toEqual({ status: 'done', claims: 7 });
      const want = runPipeline(acmePage, 'initial', mode, mode === 'ai' ? mock : undefined);
      for (const w of want) {
        const got = f.byText(w.claim.claimText);
        expect(got, w.claim.claimText).toBeDefined();
        expect(got.verdict).toBe(w.result.verdict);
        expect(got.reason).toBe(w.result.reason);
        expect(got.rewrite).toBe(w.result.rewrite ?? null);
        expect(got.state).toBe('open');
      }
      expect(f.byText('Smart Export is available now on all plans.').verdict).toBe('contradicted');
      expect(f.byText('Trusted by 500+ teams worldwide.').verdict).toBe('contradicted');
    });
  }

  it('stores facts with the page position, the anchor, bindings and annotated evidence lines', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    const c = f.byText('Smart Export is available now on all plans.');
    expect(JSON.parse(c.factsJson!).position).toBeGreaterThan(0);
    expect(c.anchorText).toBe(c.claimText);
    expect(f.bindings.get(c.id)!.map((b) => `${b.refKind}:${b.source}`)).toEqual(['jira_issue:auto', 'jira_version:auto']);
    const lines = parseEvidence(c.evidenceJson).lines;
    expect(lines.find((l) => l.label === 'ACME-1 Smart Export')!.ref).toMatchObject({ kind: 'jira_issue', projectKey: 'ACME' });
  });

  it('records mode, model and tokens on the check, clears the page text, and writes check_done', async () => {
    const f = aiFake();
    const id = f.addCheck();
    await runCheck(f.deps, id, NOW);
    expect(f.checks.get(id)).toMatchObject({ status: 'done', mode: 'ai', model: 'claude-haiku-5-5', tokensIn: 1268, tokensOut: 478, flatJson: null, finishedAt: NOW });
    const done = f.calls.events.find((e) => e.kind === 'check_done')!;
    expect(done.detail).toMatchObject({ checkId: id, claims: 7, mode: 'ai', basicReason: null, truncatedAt: null });
  });

  it('the real spike-2 model output still checks the sample page (subjects it got wrong are ignored)', async () => {
    const f = makeFakes({ llm: async () => ({ claims: parseLlmArguments(spike2.parsed), tokensIn: 1, tokensOut: 1 }) });
    await runCheck(f.deps, f.addCheck(), NOW);
    expect(f.byText('Exports run 2× faster than before.').verdict).toBe('stale'); // the benchmark is bound, not "No evidence"
  });
});

describe('basic mode', () => {
  it('daily cap reached: no model call, basic, reason and cap recorded', async () => {
    const f = aiFake({ aiChecksToday: 200 });
    const id = f.addCheck();
    await runCheck(f.deps, id, NOW);
    expect(f.calls.llm).toBe(0);
    expect(f.checks.get(id)).toMatchObject({ mode: 'basic', model: null, tokensIn: null });
    expect(f.calls.events.find((e) => e.kind === 'check_done')!.detail).toMatchObject({ basicReason: 'cap', cap: 200, mode: 'basic' });
  });
  it('a cap of 0 means always basic', async () => {
    const f = aiFake({ settings: { daily_check_cap: '0' } });
    await runCheck(f.deps, f.addCheck(), NOW);
    expect(f.calls.llm).toBe(0);
  });
  it('model error: falls back to basic and says why', async () => {
    const f = makeFakes();
    const id = f.addCheck();
    expect(await runCheck(f.deps, id, NOW)).toMatchObject({ status: 'done' });
    expect(f.calls.llm).toBe(1);
    expect(f.calls.events.find((e) => e.kind === 'check_done')!.detail).toMatchObject({ basicReason: 'llm', mode: 'basic', cap: null });
  });
});

describe('failures and redelivery', () => {
  it('a truncated page is recorded', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck({ truncatedAt: 20000 }), NOW);
    expect(f.calls.events.find((e) => e.kind === 'check_done')!.detail).toMatchObject({ truncatedAt: 20000 });
  });
  it('bad stored text fails the check without throwing, and says nothing about the page', async () => {
    const f = makeFakes();
    const id = f.addCheck({ flatJson: '{not json' });
    expect(await runCheck(f.deps, id, NOW)).toEqual({ status: 'failed' });
    expect(f.checks.get(id)).toMatchObject({ status: 'failed', error: 'The check did not finish.' });
  });
  it('missing page text fails the check', async () => {
    const f = makeFakes();
    const id = f.addCheck({ flatJson: null });
    expect((await runCheck(f.deps, id, NOW)).status).toBe('failed');
  });
  it('a Jira error fails the check rather than reporting "No evidence found"', async () => {
    const f = makeFakes();
    f.deps.jira.searchCandidates = async () => {
      throw new Error('403');
    };
    const id = f.addCheck();
    expect((await runCheck(f.deps, id, NOW)).status).toBe('failed');
    expect(f.claims.size).toBe(0);
  });
  it('a redelivered job for a finished check does nothing; an unknown check is skipped', async () => {
    const f = makeFakes();
    const id = f.addCheck();
    await runCheck(f.deps, id, NOW);
    const inserted = f.calls.insertClaim;
    expect((await runCheck(f.deps, id, NOW)).status).toBe('skipped');
    expect((await runCheck(f.deps, 'nope', NOW)).status).toBe('skipped');
    expect(f.calls.insertClaim).toBe(inserted);
  });
});

describe('a second check continues the claims on file', () => {
  it('keeps ids, state, legal key, pinned comment and user bindings; refreshes the rest', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    const a = f.byText('Smart Export is available now on all plans.');
    const t = f.byText('Trusted by 500+ teams worldwide.');
    Object.assign(a, { state: 'with_legal', legalIssueKey: 'LEG-1', inlineCommentId: '555' });
    f.bindings.set(t.id, [{ ...NONE_BINDING, source: 'user' }]);
    const ids = [...f.claims.keys()].sort();

    await runCheck(f.deps, f.addCheck({ contentVersion: 4 }), '2026-12-20T10:00:00.000Z');
    expect([...f.claims.keys()].sort()).toEqual(ids);
    expect(f.claims.size).toBe(7);
    expect(f.byText(a.claimText)).toMatchObject({ id: a.id, state: 'with_legal', legalIssueKey: 'LEG-1', inlineCommentId: '555', contentVersion: 4, checkId: 'check-2' });
    // "None" survives: the claim has no evidence by the user's choice
    expect(f.byText(t.claimText).verdict).toBe('no_evidence');
    expect(f.bindings.get(t.id)).toEqual([{ ...NONE_BINDING, source: 'user' }]);
  });
  it('deletes claims that left the page and their bindings; adds new ones', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    const gone = f.byText('Built on our carbon-neutral cloud.');
    const page = JSON.parse(JSON.stringify(acmePage));
    page.content = page.content.filter((p: { content: Array<{ text: string }> }) => p.content[0].text !== gone.claimText);
    page.content.push({ type: 'paragraph', content: [{ type: 'text', text: 'Audit Log is now live for everyone.' }] });
    await runCheck(f.deps, f.addCheck({ adf: page }), NOW);
    expect(f.claims.has(gone.id)).toBe(false);
    expect(f.bindings.has(gone.id)).toBe(false);
    expect(f.claims.size).toBe(7);
    expect(f.byText('Audit Log is now live for everyone.')).toBeDefined();
  });
  it('logs verdict_changed when a re-check flips a verdict', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    f.setState('moved');
    await runCheck(f.deps, f.addCheck(), '2026-12-20T10:00:00.000Z');
    const timing = f.byText('Smart Export is coming in February.');
    expect(timing.verdict).toBe('contradicted');
    expect(timing.verdictChangedAt).toBe('2026-12-20T10:00:00.000Z');
    expect(f.calls.events.filter((e) => e.kind === 'verdict_changed').map((e) => e.detail)).toEqual([expect.objectContaining({ from: 'supported', to: 'contradicted', trigger: 'check' })]);
  });
});

describe('library binding (brief 10.3 step 2)', () => {
  it('an approved claim brings its bindings and shows "Approved by"', async () => {
    const f = makeFakes({
      library: [{
        id: 'lib-1', canonicalText: 'Audit Log is now live for every workspace.', claimType: 'availability',
        bindings: [{ refKind: 'jira_issue', refId: '20002' }], status: 'approved', approvedBy: 'Dana', approvedAt: '2026-12-01T00:00:00.000Z',
      }],
    });
    await runCheck(f.deps, f.addCheck(), NOW);
    const c = f.byText('Audit Log is now live for every workspace.');
    expect(c.libraryId).toBe('lib-1');
    expect(f.bindings.get(c.id)!.some((b) => b.refKind === 'library')).toBe(true);
    expect(parseEvidence(c.evidenceJson).lines.find((l) => l.source === 'library')!.value).toBe('Approved by Dana on 1 Dec 2026');
  });
});

describe('sanity', () => {
  it('the engine golden pipeline has the same seven claims', () => expect(TEXTS).toHaveLength(7));
});
