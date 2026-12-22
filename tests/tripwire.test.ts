import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import { runPipeline } from './helpers/pipeline';
import { doneEvent, makeTripwire, moveEvent, OWNER } from './helpers/tripwire-fakes';
import { panelCopy } from '../src/copy/strings';
import * as flows from '../src/resolvers/flows';
import * as ledger from '../src/resolvers/ledgerFlows';
import { makeLedger } from './helpers/ledger-fakes';

// Brief 7.3 flows 2 and 3, 10.5. The expected verdicts are the golden "moved" and "released" states of 20.4.

const TIMING = 'Smart Export is coming in February.';
const AVAILABLE = 'Smart Export is available now on all plans.';
const SOC2 = 'Acme Notes is SOC 2 certified.';
const at = (hours: number) => new Date(Date.parse('2026-12-20T10:00:00.000Z') + hours * 3600_000).toISOString();

async function checked() {
  const t = makeTripwire();
  await t.checked();
  t.events.length = 0;
  return t;
}
const released = (id: string) => ({ eventType: 'avi:jira:released:version', version: { id } });

describe('a fix-version move (the demo)', () => {
  it('gives the golden "moved" verdicts within one job and posts one footer comment mentioning the owner', async () => {
    const t = await checked();
    t.f.setState('moved');
    const out = await t.jira(moveEvent, at(0));
    for (const w of runPipeline(acmePage, 'moved', 'basic')) {
      expect(t.f.byText(w.claim.claimText).verdict, w.claim.claimText).toBe(w.result.verdict);
    }
    expect(t.f.byText(TIMING).reason).toBe('Release Acme 4.3 is planned for 12 Mar 2027, after February 2027.');
    expect(out).toMatchObject({ comments: 1 });
    expect(t.footers).toHaveLength(1);
    expect(t.footers[0].adf).toContain(`"type":"mention","attrs":{"id":"${OWNER}"}`);
    expect(t.footers[0].adf).toContain(`'${TIMING}': Supported → Contradicted by evidence`);
    expect(t.footers[0].adf).toContain('1 claim changed');
    expect(t.events.map((e) => e.kind)).toEqual(['verdict_changed', 'comment_posted']);
    expect(t.events[0]).toMatchObject({ actor: 'app', detail: { trigger: 'jira' } });
  });

  it('a second delivery of the same event changes and posts nothing', async () => {
    const t = await checked();
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    await t.jira(moveEvent, at(0.01));
    expect(t.footers).toHaveLength(1);
  });

  it('records when the claims were last re-checked, also when nothing changed', async () => {
    const t = await checked();
    await t.jira(moveEvent, at(1));
    expect(t.footers).toHaveLength(0);
    expect(t.events).toEqual([]);
    expect(t.f.byText(TIMING).checkedAt).toBe(at(1));
  });

  it('leaves dismissed and fixed claims alone', async () => {
    const t = await checked();
    t.f.byText(TIMING).state = 'dismissed';
    t.f.byText(AVAILABLE).state = 'fixed';
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    expect(t.f.byText(TIMING).verdict).toBe('supported');
    expect(t.footers).toHaveLength(0);
  });

  it('does nothing for a work item no claim depends on', async () => {
    const t = await checked();
    expect(await t.jira({ ...doneEvent, issue: { id: '999' } }, at(0))).toEqual({ claims: 0, changed: 0, comments: 0 });
    expect(t.touched).toEqual([]);
  });
});

describe('one footer comment per page per six hours, the rest batched', () => {
  async function movedThenReleased() {
    const t = await checked();
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    t.f.setState('released');
    await t.jira(doneEvent, at(1));
    return t;
  }

  it('holds the "after release" changes, then the scheduled sweep posts them together', async () => {
    const t = await movedThenReleased();
    expect(t.f.byText(AVAILABLE)).toMatchObject({ verdict: 'supported', reason: 'Release Acme 4.3 shipped on 19 Dec 2026.' });
    expect(t.f.byText(TIMING)).toMatchObject({ verdict: 'stale', rewrite: 'Smart Export is available now.' });
    expect(t.footers).toHaveLength(1);

    await t.sweep(at(5));
    expect(t.footers).toHaveLength(1);
    await t.sweep(at(6.5));
    expect(t.footers).toHaveLength(2);
    expect(t.footers[1].adf).toContain('2 claims changed');
    expect(t.footers[1].adf).toContain(`'${AVAILABLE}': Contradicted by evidence → Supported`);
    expect(t.footers[1].adf).toContain(`'${TIMING}': Contradicted by evidence → Stale evidence`);
    await t.sweep(at(13));
    expect(t.footers).toHaveLength(2);
  });

  it('posts nothing when a change was undone before the comment was due', async () => {
    const t = await checked();
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    t.f.setState('initial');
    await t.jira(moveEvent, at(1));
    t.f.setState('moved');
    await t.jira(moveEvent, at(2));
    await t.sweep(at(8));
    expect(t.footers).toHaveLength(1);
  });
});

describe('release events (no wait for the sweep)', () => {
  it('a release date slipping past February contradicts the timing claim', async () => {
    const t = await checked();
    t.f.env.versionPatch['10041'] = { releaseDate: '2027-03-12' };
    await t.jira({ eventType: 'avi:jira:updated:version', version: { id: '10041' } }, at(0));
    expect(t.f.byText(TIMING)).toMatchObject({ verdict: 'contradicted', reason: 'Release Acme 4.2 is planned for 12 Mar 2027, after February 2027.' });
    expect(t.f.byText(AVAILABLE).reason).toBe("Release Acme 4.2 isn't released yet; it's planned for 12 Mar 2027.");
    expect(t.footers).toHaveLength(1);
    expect(t.footers[0].adf).toContain(`'${TIMING}': Supported → Contradicted by evidence`);
  });

  it('releasing the version flips both Smart Export claims', async () => {
    const t = await checked();
    t.f.env.versionPatch['10041'] = { released: true, releaseDate: '2026-12-20' };
    await t.jira(released('10041'), at(0));
    expect(t.f.byText(AVAILABLE)).toMatchObject({ verdict: 'supported', reason: 'Release Acme 4.2 shipped on 20 Dec 2026.' });
    expect(t.f.byText(TIMING)).toMatchObject({ verdict: 'stale', rewrite: 'Smart Export is available now.' });
    expect(t.footers[0].adf).toContain('2 claims changed');
  });
});

describe('the scheduled sweep (no event)', () => {
  it('picks up a version released without an event', async () => {
    const t = await checked();
    t.f.env.versionPatch['10041'] = { released: true, releaseDate: '2026-12-20' };
    await t.sweep(at(0));
    expect(t.f.byText(TIMING).verdict).toBe('stale');
    expect(t.footers[0].adf).toContain('a scheduled check found');
  });

  it('a certificate expiring turns the security claim stale', async () => {
    const t = await checked();
    await t.sweep('2027-07-09T00:30:00.000Z');
    expect(t.f.byText(SOC2)).toMatchObject({ verdict: 'stale', reason: 'SOC 2 Type II report expired on 8 Jul 2027.' });
    expect(t.footers).toHaveLength(1);
    expect(t.footers[0].adf).toContain(`'${SOC2}': Needs qualifier → Stale evidence`);
  });

  it('retries a refused comment on the next run', async () => {
    const t = await checked();
    t.f.setState('moved');
    t.site.footerRefused = true;
    await t.jira(moveEvent, at(0));
    expect(t.events.filter((e) => e.kind === 'comment_posted')).toEqual([]);
    t.site.footerRefused = false;
    await t.sweep(at(1));
    expect(t.footers).toHaveLength(1);
  });

  it('posts nothing on a page the app can no longer see', async () => {
    const t = await checked();
    t.f.setState('moved');
    t.site.pageFound = false;
    await t.jira(moveEvent, at(0));
    expect(t.footers).toHaveLength(0);
  });

  it('a failed Jira read fails the job, so it is retried, and posts nothing', async () => {
    const t = await checked();
    t.deps.jira = { ...t.deps.jira, getProjectVersions: async () => Promise.reject(new Error('Jira 503')) };
    await expect(t.jira(moveEvent, at(0))).rejects.toThrow('503');
    expect(t.footers).toHaveLength(0);
    expect(t.events).toEqual([]);
  });
});

describe('pinned comments', () => {
  async function pinned() {
    const t = await checked();
    const claim = t.f.byText(TIMING);
    await flows.pinComment(t.ports, claim.id, { accountId: 'u1' });
    t.pinned.set('cm-1', { version: 1, body: t.log.createdComments[0].body });
    return t;
  }

  it('is rewritten with the new verdict, reason and wording', async () => {
    const t = await pinned();
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    expect(t.pinned.get('cm-1')!.version).toBe(2);
    expect(t.pinned.get('cm-1')!.body).toContain('Contradicted by evidence: Release Acme 4.3 is planned for 12 Mar 2027, after February 2027.');
    expect(t.pinned.get('cm-1')!.body).toContain('Smart Export is coming in March 2027.');
  });

  it('is left alone when nothing it says changed', async () => {
    const t = await pinned();
    await t.sweep('2026-12-21T10:00:00.000Z');
    expect(t.site.updates).toBe(0);
  });

  it('stays masked when it was masked', async () => {
    const t = await pinned();
    t.pinned.set('cm-1', { version: 1, body: `<p>Substantiate · Supported: ${panelCopy.hiddenReason}</p>` });
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    expect(t.pinned.get('cm-1')!.body).not.toMatch(/Acme 4|March/);
  });

  it('forgets a comment someone deleted, so it can be pinned again', async () => {
    const t = await pinned();
    t.pinned.clear();
    t.f.setState('moved');
    await t.jira(moveEvent, at(0));
    expect(t.f.byText(TIMING).inlineCommentId).toBeNull();
  });
});

describe('Run tripwires now (ledger)', () => {
  it('queues the sweep in the name of whoever clicked', async () => {
    const t = makeLedger();
    await t.checked();
    expect(await ledger.runTripwires(t.ledger, { accountId: 'u9' })).toEqual({ claims: 7 });
    expect(t.jobs).toEqual([{ kind: 'claims', claimIds: [...t.f.claims.keys()], trigger: 'manual', actor: 'u9' }, { kind: 'notices' }]);
  });

  it('shows in Activity who ran it, and words the footer comment', async () => {
    const t = await checked();
    t.f.setState('moved');
    await t.run({ kind: 'claims', claimIds: [...t.f.claims.keys()], trigger: 'manual', actor: 'u9' }, at(0));
    expect(t.events[0]).toMatchObject({ kind: 'verdict_changed', actor: 'u9', detail: { trigger: 'manual' } });
    expect(t.footers[0].adf).toContain('someone ran the tripwires');
    expect(ledger.eventText(t.events.at(-1)!)).toBe('Footer comment posted: 1 claim changed');
  });
});

describe('At risk "Changed" (brief 11.5)', () => {
  it('is when the verdict changed, or when the page was checked, never the last background re-check', async () => {
    const t = makeLedger();
    await t.checked();
    const bench = t.f.byText('Exports run 2× faster than before.');
    const checkedAt = t.f.checks.get(bench.checkId)!.finishedAt!;
    bench.checkedAt = at(5); // what a tripwire re-check records
    const { rows } = await ledger.atRisk(t.ledger);
    expect(rows.find((r) => r.id === bench.id)!.changedAt).toBe(checkedAt);
    bench.verdictChangedAt = at(2);
    expect((await ledger.atRisk(t.ledger)).rows.find((r) => r.id === bench.id)!.changedAt).toBe(at(2));
  });
});

describe('the panel says when a background re-check last ran (brief 6.6)', () => {
  it('only once something was re-checked after the check', async () => {
    const t = await checked();
    const before = await flows.loadPanel(t.ports, '100');
    expect(before.ok && before.panel.recheckedAt).toBeNull();
    await t.sweep(at(2));
    const after = await flows.loadPanel(t.ports, '100');
    expect(after.ok && after.panel.recheckedAt).toBe(at(2));
  });
});

describe('evidence deleted from the register', () => {
  it('posts no footer comment when the sweep finds a claim whose row is gone', async () => {
    const { makeTripwire } = await import('./helpers/tripwire-fakes');
    const t = makeTripwire();
    await t.checked();
    t.f.env.register = t.f.env.register.filter((e) => e.id !== 'ev-soc2');
    await t.sweep('2026-12-20T10:00:00.000Z');
    await t.sweep('2026-12-20T17:00:00.000Z');
    expect(t.f.byText('Acme Notes is SOC 2 certified.').verdict).toBe('no_evidence');
    expect(t.footers).toEqual([]);
  });
});
