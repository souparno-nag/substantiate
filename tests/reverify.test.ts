import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import { makeFakes, NOW } from './helpers/fakes';
import { runPipeline } from './helpers/pipeline';
import { runCheck } from '../src/jobs/checkWorker';
import { reverifyClaims } from '../src/jobs/reverify';
import { NONE_BINDING } from '../src/shared/records';

async function checked() {
  const f = makeFakes();
  await runCheck(f.deps, f.addCheck(), NOW);
  f.calls.events.length = 0;
  return f;
}
const ids = (f: Awaited<ReturnType<typeof checked>>) => [...f.claims.keys()];
const LATER = '2026-12-20T11:00:00.000Z';

describe('reverifyClaims (no LLM, Jira read asApp)', () => {
  it('after the fix-version move the timing claim flips and the others match the golden "moved" state', async () => {
    const f = await checked();
    f.setState('moved');
    const out = await reverifyClaims(f.deps, ids(f), LATER, 'user-1');
    const want = runPipeline(acmePage, 'moved', 'basic');
    for (const w of want) {
      const got = f.byText(w.claim.claimText);
      expect(got.verdict, w.claim.claimText).toBe(w.result.verdict);
      expect(got.reason).toBe(w.result.reason);
      expect(got.rewrite).toBe(w.result.rewrite ?? null);
    }
    const timing = out.find((o) => f.claims.get(o.id)!.claimText === 'Smart Export is coming in February.')!;
    expect(timing).toMatchObject({ before: 'supported', after: 'contradicted', changed: true });
    expect(f.byText('Smart Export is coming in February.').verdictChangedAt).toBe(LATER);
    expect(f.calls.events.filter((e) => e.kind === 'verdict_changed').map((e) => e.detail)).toEqual([
      { claim: 'Smart Export is coming in February.', from: 'supported', to: 'contradicted', trigger: 'reverify' },
    ]);
  });

  it('moves the automatic version bindings with the work item (the reverse index follows the fix version)', async () => {
    const f = await checked();
    const t = f.byText('Smart Export is coming in February.');
    expect(f.bindings.get(t.id)!.filter((b) => b.refKind === 'jira_version').map((b) => b.refId)).toEqual(['10041']);
    f.setState('moved');
    await reverifyClaims(f.deps, [t.id], LATER, null);
    expect(f.bindings.get(t.id)!.filter((b) => b.refKind === 'jira_version').map((b) => b.refId)).toEqual(['10042']);
    expect(f.bindings.get(t.id)!.some((b) => b.refKind === 'jira_issue' && b.refId === '20001')).toBe(true);
  });

  it('after the release both Smart Export claims flip again (golden "released")', async () => {
    const f = await checked();
    f.setState('moved');
    await reverifyClaims(f.deps, ids(f), LATER, null);
    f.setState('released');
    await reverifyClaims(f.deps, ids(f), '2026-12-20T12:00:00.000Z', null);
    expect(f.byText('Smart Export is available now on all plans.')).toMatchObject({ verdict: 'supported', reason: 'Release Acme 4.3 shipped on 19 Dec 2026.' });
    expect(f.byText('Smart Export is coming in February.')).toMatchObject({ verdict: 'stale', rewrite: 'Smart Export is available now.' });
  });

  it('writes nothing for claims whose result did not change, and logs no events', async () => {
    const f = await checked();
    const out = await reverifyClaims(f.deps, ids(f), NOW, null);
    expect(out.every((o) => !o.changed)).toBe(true);
    expect(f.calls.updateVerdict).toBe(0);
    expect(f.calls.events).toEqual([]);
  });

  it('updates evidence as-of dates on a later day without calling it a verdict change', async () => {
    const f = await checked();
    const out = await reverifyClaims(f.deps, ids(f), '2026-12-21T09:00:00.000Z', null);
    const a = out.find((o) => f.claims.get(o.id)!.claimText === 'Smart Export is available now on all plans.')!;
    expect(a).toMatchObject({ before: 'contradicted', after: 'contradicted', changed: true });
    expect(f.calls.events).toEqual([]);
  });

  it('a changed register entry flips a claim bound to it', async () => {
    const f = await checked();
    f.env.register = f.env.register.map((e) => (e.title === 'Active customer teams' ? { ...e, valueNum: 600 } : e));
    await reverifyClaims(f.deps, ids(f), LATER, null);
    expect(f.byText('Trusted by 500+ teams worldwide.').verdict).toBe('supported');
  });

  it('a user "None" binding gives No evidence found', async () => {
    const f = await checked();
    const a = f.byText('Smart Export is available now on all plans.');
    f.bindings.set(a.id, [{ ...NONE_BINDING, source: 'user' }]);
    await reverifyClaims(f.deps, [a.id], LATER, null);
    expect(f.byText(a.claimText)).toMatchObject({ verdict: 'no_evidence', rewrite: null });
  });

  it('a user binding to a Jira version alone is read through the version lookup', async () => {
    const f = await checked();
    const a = f.byText('Smart Export is available now on all plans.');
    f.bindings.set(a.id, [{ refKind: 'jira_version', refId: '10040', source: 'user' }]); // Acme 4.1, released 30 Nov
    await reverifyClaims(f.deps, [a.id], LATER, null);
    expect(f.byText(a.claimText)).toMatchObject({ verdict: 'supported', reason: 'Release Acme 4.1 shipped on 30 Nov 2026.' });
  });

  it('ignores ids that are not on file and empty input', async () => {
    const f = await checked();
    expect(await reverifyClaims(f.deps, ['nope'], LATER, null)).toEqual([]);
    expect(await reverifyClaims(f.deps, [], LATER, null)).toEqual([]);
  });

  it('keeps state, legal key and pinned comment untouched', async () => {
    const f = await checked();
    const a = f.byText('Smart Export is available now on all plans.');
    Object.assign(a, { state: 'with_legal', legalIssueKey: 'LEG-2', inlineCommentId: '9' });
    f.setState('released');
    await reverifyClaims(f.deps, [a.id], LATER, null);
    expect(f.byText(a.claimText)).toMatchObject({ state: 'with_legal', legalIssueKey: 'LEG-2', inlineCommentId: '9', verdict: 'supported' });
  });

  it('keeps the current release in the context when a register-only benchmark claim is re-verified alone', async () => {
    const f = await checked();
    const bench = f.byText('Exports run 2× faster than before.');
    f.bindings.set(bench.id, [{ refKind: 'evidence', refId: 'ev-bench', source: 'user' }]); // Change evidence → Register only
    await reverifyClaims(f.deps, ids(f), LATER, null);
    expect(f.byText(bench.claimText).reason).toContain('the current release is Acme 4.1');
    const out = await reverifyClaims(f.deps, [bench.id], LATER, null);
    expect(out).toHaveLength(1);
    expect(f.byText(bench.claimText).reason).toContain('the current release is Acme 4.1');
  });
});

describe('register rows that no longer exist (Remove sample, then Load sample)', () => {
  const renamed = (f: ReturnType<typeof makeFakes>) => (f.env.register = f.env.register.map((e) => ({ ...e, id: `new-${e.id}` })));
  const verdicts = (f: ReturnType<typeof makeFakes>) => [...f.claims.values()].map((c) => `${c.claimText} ${c.verdict}`).sort();

  it('binds the new row with the same evidence, so nothing changes', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    const before = verdicts(f);
    renamed(f);
    await reverifyClaims(f.deps, [...f.claims.keys()], NOW, 'app', 'scheduled');
    expect(verdicts(f)).toEqual(before);
    expect(f.calls.events.filter((e) => e.kind === 'verdict_changed')).toEqual([]);
    const soc2 = f.byText('Acme Notes is SOC 2 certified.').id;
    expect(f.bindings.get(soc2)).toContainEqual({ refKind: 'evidence', refId: 'new-ev-soc2', source: 'auto' });
    expect(JSON.stringify([...f.bindings.values()])).not.toMatch(/"ev-/);
  });

  it('a change caused only by deleted evidence is logged as such, not as a tripwire', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    f.env.register = f.env.register.filter((e) => e.id !== 'ev-soc2');
    await reverifyClaims(f.deps, [...f.claims.keys()], NOW, 'app', 'scheduled');
    expect(f.byText('Acme Notes is SOC 2 certified.').verdict).toBe('no_evidence');
    expect(f.calls.events.filter((e) => e.kind === 'verdict_changed').map((e) => e.detail?.trigger)).toEqual(['evidence']);
  });

  it('keeps a row a person picked, and still announces nothing', async () => {
    const f = makeFakes();
    await runCheck(f.deps, f.addCheck(), NOW);
    const id = f.byText('Acme Notes is SOC 2 certified.').id;
    f.bindings.set(id, [{ refKind: 'evidence', refId: 'ev-soc2', source: 'user' }]);
    renamed(f);
    await reverifyClaims(f.deps, [id], NOW, 'app', 'scheduled');
    expect(f.bindings.get(id)).toEqual([{ refKind: 'evidence', refId: 'ev-soc2', source: 'user' }]);
    expect(f.calls.events.find((e) => e.kind === 'verdict_changed')?.detail?.trigger).toBe('evidence');
  });
});
