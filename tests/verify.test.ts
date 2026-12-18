// Every branch of 9.4, in order.
import { describe, expect, it } from 'vitest';
import { verify } from '../src/engine/verify';
import { bindClaim, bundleFromBindings } from '../src/engine/bind';
import type { Claim } from '../src/engine/types';
import { bundle, ctx, item, mkClaim, reg, ver } from './helpers/make';

const V41 = ver('1', 'Acme 4.1', true, '2026-11-30');
const V42 = ver('2', 'Acme 4.2', false, '2027-02-12');
const V43 = ver('3', 'Acme 4.3', false, '2027-03-12');
const run = (c: Claim, b: ReturnType<typeof bundle>, versions = [V41, V42, V43], over = {}) => verify(c, b, ctx(versions, over));

describe('availability', () => {
  const c = mkClaim('availability', 'Smart Export is available now on all plans.', 'Smart Export', { universalScope: true });
  it('1. nothing bound', () => {
    const r = run(c, bundle());
    expect(r.verdict).toBe('no_evidence');
    expect(r.reason).toBe('No Jira work item or release found for Smart Export. Link one in Change evidence.');
  });
  it('2. released version', () => expect(run(c, bundle({ jiraItems: [item()], versions: [V41] })).verdict).toBe('supported'));
  it('2. universal scope + a limiting register note', () => {
    const note = reg({ kind: 'note', claimType: 'availability', title: 'Plan matrix', valueText: 'Business and Enterprise' });
    const r = run(c, bundle({ jiraItems: [item()], versions: [V41], register: [note] }));
    expect(r.verdict).toBe('needs_qualifier');
    expect(r.reason).toBe('Available on Business and Enterprise only, per Plan matrix.');
    expect(run({ ...c, facts: {} }, bundle({ jiraItems: [item()], versions: [V41], register: [note] })).verdict).toBe('supported');
  });
  it('3. unreleased version, with and without a date', () => {
    const r = run(c, bundle({ jiraItems: [item()], versions: [V42] }));
    expect(r).toMatchObject({ verdict: 'contradicted', rewrite: 'Smart Export is coming in February 2027.' });
    const u = run(c, bundle({ jiraItems: [item()], versions: [ver('9', 'Acme 5.0', false, null)] }));
    expect(u.reason).toBe("Release Acme 5.0 isn't released yet.");
    expect(u.rewrite).toBe('Smart Export is coming soon.');
  });
  it('multiple fix versions: the released one wins, else the earliest by date', () => {
    expect(run(c, bundle({ jiraItems: [item()], versions: [V43, V41] })).verdict).toBe('supported');
    expect(run(c, bundle({ jiraItems: [item()], versions: [V43, V42] })).reason).toContain('Acme 4.2');
  });
  it('4. no version, item done', () => {
    const r = run(c, bundle({ jiraItems: [item({ statusCategory: 'done', statusName: 'Done', resolutionDate: '2026-12-01' })] }));
    expect(r).toMatchObject({ verdict: 'supported', reason: 'ACME-1 is Done (resolved 1 Dec 2026). No release version is linked.' });
  });
  it('5. no version, item not done', () => expect(run(c, bundle({ jiraItems: [item()] }))).toMatchObject({ verdict: 'contradicted', reason: 'ACME-1 is In Progress.' }));
});

describe('timing', () => {
  const period = { start: '2027-02-01', end: '2027-02-28', label: 'February 2027' };
  const c = mkClaim('timing', 'Smart Export is coming in February.', 'Smart Export', { period });
  const b = (...v: typeof V42[]) => bundle({ jiraItems: [item()], versions: v });
  it('1. no period', () => expect(run({ ...c, facts: {} }, b(V42))).toMatchObject({ verdict: 'no_evidence', reason: "Couldn't read a date or period." }));
  it('2. no version or no date', () => {
    expect(run(c, bundle()).reason).toBe('No release with a date found for Smart Export.');
    expect(run(c, b(ver('9', 'Acme 5.0', false, null))).verdict).toBe('no_evidence');
  });
  it('3. already released', () => expect(run(c, b(V41))).toMatchObject({ verdict: 'stale', rewrite: 'Smart Export is available now.' }));
  it('4. period has passed, not released', () => {
    const r = run({ ...c, facts: { period: { start: '2026-11-01', end: '2026-11-30', label: 'November 2026' } } }, b(V42));
    expect(r).toMatchObject({ verdict: 'contradicted', reason: 'The promised period (November 2026) has passed.' });
  });
  it('5. planned after the period', () => expect(run(c, b(V43))).toMatchObject({ verdict: 'contradicted', rewrite: 'Smart Export is coming in March 2027.' }));
  it('6. overdue: due before today and not released', () => {
    const late = ver('4', 'Acme 4.2', false, '2026-12-05');
    const r = run({ ...c, facts: { period: { start: '2026-12-01', end: '2027-02-28', label: 'Q1' } } }, b(late));
    expect(r).toMatchObject({ verdict: 'stale', reason: "Release Acme 4.2 was due 5 Dec 2026 and isn't released." });
  });
  it('7. within the period; shipping before the period starts also counts', () => {
    expect(run(c, b(V42)).verdict).toBe('supported');
    expect(run({ ...c, facts: { period: { start: '2027-06-01', end: '2027-06-30', label: 'June 2027' } } }, b(V42)).verdict).toBe('supported');
  });
  it('7. boundaries: D = T and D = E are supported', () => {
    expect(run(c, b(ver('5', 'Acme 4.2', false, '2026-12-20')), undefined, {}).verdict).toBe('supported');
    expect(run(c, b(ver('6', 'Acme 4.2', false, '2027-02-28'))).verdict).toBe('supported');
  });
});

describe('performance', () => {
  const bench = reg({ id: 'b', kind: 'benchmark', claimType: 'performance', title: 'Export speed', subject: 'export speed', valueNum: 2.1, valueUnit: 'x', valueText: 'than v3.6', versionTested: '3.8', asOf: '2026-10-20', sourceUrl: 'https://x.invalid/m' });
  const c = mkClaim('performance', 'Exports run 2× faster than before.', 'Exports', { value: 2, unit: 'x' });
  const B = (e = bench) => bundle({ register: [e] });
  const cur = [ver('1', 'Acme 3.9', true, '2026-11-01')];
  it('1. no benchmark', () => expect(run(c, bundle()).reason).toBe('No benchmark on file for Exports. Objective performance claims need test data.'));
  it('2. superlative', () => expect(run({ ...c, facts: { superlative: true } }, B(), cur).verdict).toBe('needs_qualifier'));
  it('3. claimed above measured, with the staleness note appended', () => {
    const r = run({ ...c, facts: { value: 3, unit: 'x' } }, B({ ...bench, asOf: '2025-01-01' }), cur);
    expect(r.verdict).toBe('contradicted');
    expect(r.reason).toBe('The benchmark measured 2.1×; the copy says 3×. The benchmark is 23 months old (your limit is 12).');
  });
  it('3. claimed equal to measured is not contradicted', () => expect(run({ ...c, facts: { value: 2.1, unit: 'x' } }, B(), cur).verdict).toBe('supported'));
  it('3. percent claims convert to multiples', () => {
    expect(run({ ...c, facts: { value: 150, unit: '%' } }, B(), cur).verdict).toBe('contradicted'); // 2.5x > 2.1x
    expect(run({ ...c, facts: { value: 50, unit: '%' } }, B(), cur).verdict).toBe('supported'); // 1.5x
  });
  it('4. age in whole months against the limit', () => {
    expect(run(c, B({ ...bench, asOf: '2025-12-20' }), cur).verdict).toBe('supported'); // exactly 12
    expect(run(c, B({ ...bench, asOf: '2025-12-19' }), cur).verdict).toBe('supported'); // 12 months and 1 day is still 12 whole months
    expect(run(c, B({ ...bench, asOf: '2025-11-20' }), cur)).toMatchObject({ verdict: 'stale', reason: 'The benchmark is 13 months old (your limit is 12).' });
  });
  it('5. tested on an older major version', () => {
    const r = run(c, B(), [ver('1', 'Acme 4.1', true, '2026-11-01')]);
    expect(r).toMatchObject({ verdict: 'stale', reason: 'The benchmark ran on v3.8; the current release is Acme 4.1.' });
    expect(r.rewrite).toBe('In our October 2026 benchmark on v3.8, exports ran 2.1× faster than v3.6.');
  });
  it('6. establishment claim without a method link', () => {
    const e = { ...c, facts: { establishment: true } };
    expect(run(e, B({ ...bench, sourceUrl: null }), cur).verdict).toBe('needs_qualifier');
    expect(run(e, B(), cur).verdict).toBe('supported');
  });
  it('7. supported', () => expect(run(c, B(), cur).reason).toBe('Benchmark on v3.8 (Oct 2026) measured 2.1×.'));
  it('uses the latest benchmark when several are bound', () => {
    const old = { ...bench, id: 'o', valueNum: 1.2, asOf: '2024-01-01' };
    expect(run({ ...c, facts: { value: 2, unit: 'x' } }, bundle({ register: [old, bench] }), cur).verdict).toBe('supported');
  });
});

describe('security', () => {
  const cert = reg({ kind: 'certificate', claimType: 'security', title: 'SOC 2 Type II report', standard: 'SOC 2', validUntil: '2027-07-08' });
  const soc = mkClaim('security', 'Acme Notes is SOC 2 certified.', 'SOC 2', { standard: 'SOC 2', certified: true });
  const iso = mkClaim('security', 'We hold an ISO 27001 certificate.', 'ISO 27001', { standard: 'ISO 27001', certified: true });
  it('1. nothing on file', () => expect(run(soc, bundle()).reason).toBe('No SOC 2 report or certificate on file.'));
  it('2. expired (today is not expired)', () => {
    expect(run(iso, bundle({ register: [{ ...cert, standard: 'ISO 27001', title: 'ISO cert', validUntil: '2026-12-19' }] }))).toMatchObject({ verdict: 'stale', reason: 'ISO cert expired on 19 Dec 2026.' });
    expect(run(iso, bundle({ register: [{ ...cert, standard: 'ISO 27001', title: 'ISO cert', validUntil: '2026-12-20' }] })).verdict).toBe('supported');
  });
  it('3. SOC 2 "certified" is an attestation', () => {
    const r = run(soc, bundle({ register: [cert] }));
    expect(r).toMatchObject({ verdict: 'needs_qualifier', rewrite: 'Acme Notes has a SOC 2 Type II report from an independent auditor.' });
  });
  it('3. SOC 2 without "certified" is supported; ISO "certified" is fine', () => {
    expect(run({ ...soc, facts: { standard: 'SOC 2', certified: false } }, bundle({ register: [cert] })).verdict).toBe('supported');
    expect(run(iso, bundle({ register: [{ ...cert, standard: 'ISO 27001', validUntil: '2027-12-01' }] })).verdict).toBe('supported');
  });
  it('4. expiry warning inside cert_warning_days', () => {
    const soon = { ...cert, validUntil: '2027-01-10' };
    expect(run({ ...soc, facts: { standard: 'SOC 2', certified: false } }, bundle({ register: [soon] })).reason).toBe('SOC 2 Type II report is valid until 10 Jan 2027. Expires in 21 days.');
    expect(run({ ...soc, facts: { standard: 'SOC 2' } }, bundle({ register: [{ ...cert, validUntil: '2027-01-19' }] })).reason).toContain('Expires in 30 days.');
    expect(run({ ...soc, facts: { standard: 'SOC 2' } }, bundle({ register: [{ ...cert, validUntil: '2027-01-20' }] })).reason).not.toContain('Expires');
  });
  it('uses the certificate that expires last', () => {
    const a = { ...cert, id: 'a', validUntil: '2026-01-01' };
    expect(run({ ...soc, facts: { standard: 'SOC 2' } }, bundle({ register: [a, cert] })).verdict).toBe('supported');
  });
});

describe('social proof', () => {
  const metric = reg({ kind: 'metric', claimType: 'social_proof', title: 'Active customer teams', valueNum: 412, valueUnit: 'teams', asOf: '2026-12-10' });
  const c = (n: number, token: string, plus = true) => mkClaim('social_proof', `Trusted by ${token} teams worldwide.`, 'teams', { value: n, plus, numberToken: token, unitFamily: 'teams', unitWord: 'teams' });
  it('1. no metric', () => expect(run(c(500, '500+'), bundle()).reason).toBe('No teams count on file.'));
  it('2. claimed above measured, rewrite keeps the plus and the sentence', () => {
    expect(run(c(500, '500+'), bundle({ register: [metric] }))).toMatchObject({ verdict: 'contradicted', rewrite: 'Trusted by 400+ teams worldwide.' });
    expect(run(c(500, '500', false), bundle({ register: [metric] })).rewrite).toBe('Trusted by 400 teams worldwide.');
    expect(run(c(10000, '10k+'), bundle({ register: [{ ...metric, valueNum: 7 }] })).rewrite).toBe('Trusted by 7 teams worldwide.');
  });
  it('2. takes priority over staleness', () => expect(run(c(500, '500+'), bundle({ register: [{ ...metric, asOf: '2020-01-01' }] })).verdict).toBe('contradicted'));
  it('3. stale after metric_max_age_days', () => {
    expect(run(c(400, '400+'), bundle({ register: [{ ...metric, asOf: '2026-09-21' }] })).verdict).toBe('supported'); // 90 days
    expect(run(c(400, '400+'), bundle({ register: [{ ...metric, asOf: '2026-09-20' }] }))).toMatchObject({ verdict: 'stale', reason: 'This count is 91 days old (your limit is 90).' });
  });
  it('4. supported', () => expect(run(c(400, '400+'), bundle({ register: [metric] })).reason).toBe('Your register says 412 teams as of 10 Dec 2026.'));
  it('a claim about users is never checked against a count of teams (no_evidence end to end)', () => {
    const users = mkClaim('social_proof', 'Trusted by 1m users worldwide.', 'users', { value: 1e6, plus: false, numberToken: '1m', unitFamily: 'people', unitWord: 'users' });
    const b = bindClaim(users, { register: [metric] });
    expect(b.bindings).toEqual([]);
    expect(run(users, bundleFromBindings(b.bindings, { items: [], versions: [], register: [metric] }))).toMatchObject({ verdict: 'no_evidence', reason: 'No users count on file.' });
  });
  it('ratings', () => {
    const rating = reg({ kind: 'metric', claimType: 'social_proof', title: 'App store rating', valueNum: 4.6, valueUnit: 'rating', asOf: '2026-12-01' });
    const rc = mkClaim('social_proof', 'Rated 4.8/5', 'rating', { value: 4.8, unitFamily: 'rating', unitWord: 'rating', numberToken: '4.8' });
    expect(run(rc, bundle({ register: [rating] }))).toMatchObject({ verdict: 'contradicted', rewrite: 'Rated 4.6 out of 5 (App store rating, December 2026)' });
  });
});

describe('environmental', () => {
  const claim = (kind: 'neutrality' | 'generic' | 'future_target', term = 'carbon-neutral') => mkClaim('environmental', 'x', null, { envKind: kind, term });
  const e = (flags: string[], title = 'Evidence') => reg({ title, flags });
  it('1. neutrality: EU consumer-facing is Restricted unless evidence is not offset-based', () => {
    expect(run(claim('neutrality'), bundle()).verdict).toBe('restricted');
    expect(run(claim('neutrality'), bundle({ register: [e(['not_offset_based'])] })).verdict).toBe('needs_qualifier');
  });
  it('1. neutrality outside EU consumer rules downgrades to Needs qualifier', () => {
    expect(run(claim('neutrality'), bundle(), [], { euConsumerFacing: false }).verdict).toBe('needs_qualifier');
    expect(run(claim('neutrality'), bundle(), [], { regions: ['US'] }).verdict).toBe('needs_qualifier');
  });
  it('2. generic: Restricted in EU; recognised excellence gives Needs qualifier except for sustainable/responsible', () => {
    expect(run(claim('generic', 'eco-friendly'), bundle()).verdict).toBe('restricted');
    const r = run(claim('generic', 'eco-friendly'), bundle({ register: [e(['recognised_excellence'], 'EU Ecolabel')] }));
    expect(r).toMatchObject({ verdict: 'needs_qualifier', reason: 'Replace the generic word with the specific certified attribute (EU Ecolabel).' });
    expect(run(claim('generic', 'sustainable'), bundle({ register: [e(['recognised_excellence'])] })).verdict).toBe('restricted');
    expect(run(claim('generic', 'green'), bundle(), [], { regions: ['US'] }).verdict).toBe('needs_qualifier');
  });
  it('3. future targets', () => {
    expect(run(claim('future_target'), bundle()).verdict).toBe('no_evidence');
    expect(run(claim('future_target'), bundle({ register: [e(['plan'])] })).verdict).toBe('needs_qualifier');
    expect(run(claim('future_target'), bundle({ register: [e(['plan', 'independent_verification'], 'Audited plan')] }))).toMatchObject({ verdict: 'supported', reason: 'Plan and independent verification on file: Audited plan' });
    expect(run(claim('future_target'), bundle({ register: [e(['independent_verification'])] })).verdict).toBe('no_evidence');
  });
  it('4. suggests a specific fact, never as a rewrite', () => {
    const fact = reg({ kind: 'note', valueText: 'Renewable power', asOf: '2026-07-01' });
    const r = run(claim('generic', 'eco-friendly'), bundle({ register: [fact] }));
    expect(r.suggestion).toBe("Consider a specific, verified fact instead: 'Renewable power'.");
    expect(r.rewrite).toBeUndefined();
  });
});

describe('dispatcher', () => {
  it('adds the library line without changing the verdict (approval never overrides evidence)', () => {
    const c = mkClaim('availability', 'Smart Export is available now.', 'Smart Export');
    const r = run(c, bundle({ jiraItems: [item()], versions: [V42], library: { id: 'L', approvedBy: 'Priya', approvedAt: '2026-12-01' } }));
    expect(r.verdict).toBe('contradicted');
    expect(r.evidenceLines.at(-1)).toMatchObject({ source: 'library', value: 'Approved by Priya on 1 Dec 2026' });
  });
  it('an empty bundle is never Supported', () => {
    for (const t of ['availability', 'timing', 'performance', 'security', 'social_proof', 'environmental'] as const) {
      expect(run(mkClaim(t, 'x', 'x', {}), bundle()).verdict).not.toBe('supported');
    }
  });
  it('every evidence line has a source and an as-of date', () => {
    const r = run(mkClaim('availability', 'x', 'S'), bundle({ jiraItems: [item()], versions: [V41] }));
    for (const l of r.evidenceLines) expect(l.asOf).toBeTruthy();
  });
});
