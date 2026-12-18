// Property-based tests (brief 16). fast-check, fixed seed for reproducible CI.
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import * as copy from '../src/copy/strings';
import { anchorableText, computeAnchor, flattenAdf } from '../src/engine/adf';
import { addDays } from '../src/engine/dates';
import { niceFloor, niceFloorStep, numbersIn } from '../src/engine/rewrite';
import { verify, VERIFIERS } from '../src/engine/verify';
import { VERDICTS } from '../src/engine/types';
import type { Bundle, ClaimType, Verdict } from '../src/engine/types';
import { TODAY } from './fixtures/bundles';
import { bundle, ctx, item, mkClaim, reg, ver } from './helpers/make';

const cfg = { numRuns: 300, seed: 20261220 };

describe('1. social proof', () => {
  // Biased towards the boundary: claimed within +-2 of measured as often as fully random.
  const arb = fc
    .record({ measured: fc.integer({ min: 3, max: 1_000_000 }), claimed: fc.integer({ min: 1, max: 1_000_000 }), delta: fc.integer({ min: -2, max: 2 }), near: fc.boolean(), ageDays: fc.integer({ min: 0, max: 90 }) })
    .map((r) => ({ measured: r.measured, claimed: r.near ? r.measured + r.delta : r.claimed, ageDays: r.ageDays }));
  const run = (measured: number, claimed: number, ageDays: number) => {
    const metric = reg({ kind: 'metric', claimType: 'social_proof', title: 'Teams', valueNum: measured, valueUnit: 'teams', asOf: addDays(TODAY, -ageDays) });
    const c = mkClaim('social_proof', `Trusted by ${claimed}+ teams worldwide.`, 'teams', { value: claimed, plus: true, numberToken: `${claimed}+`, unitFamily: 'teams', unitWord: 'teams' });
    return verify(c, bundle({ register: [metric] }), ctx());
  };
  it('never contradicted when claimed <= measured; always contradicted when claimed > measured', async () => {
    await fc.assert(
      fc.property(arb, ({ measured, claimed, ageDays }) => {
        const r = run(measured, claimed, ageDays);
        return claimed > measured ? r.verdict === 'contradicted' : r.verdict !== 'contradicted' && r.verdict === 'supported';
      }),
      cfg,
    );
  });
});

describe('2. timing', () => {
  const rank: Record<Verdict, number> = { supported: 0, needs_qualifier: 1, stale: 1, contradicted: 2, no_evidence: 2, restricted: 2 };
  const period = { start: '2027-02-01', end: '2027-02-28', label: 'February 2027' };
  const at = (date: string) => verify(mkClaim('timing', 'Smart Export is coming in February.', 'Smart Export', { period }), bundle({ jiraItems: [item()], versions: [ver('1', 'Acme 4.2', false, date)] }), ctx());
  const planned = fc.integer({ min: 0, max: 400 }); // days from today: planned (not overdue) dates

  it('moving a planned release date later never improves the verdict', async () => {
    await fc.assert(
      fc.property(planned, fc.integer({ min: 0, max: 400 }), (d1, extra) => {
        const a = at(addDays(TODAY, d1));
        const b = at(addDays(TODAY, d1 + extra));
        return rank[b.verdict] >= rank[a.verdict];
      }),
      cfg,
    );
  });
  it('documents the boundary: an overdue date (before today) is Stale, so moving it into the period is an improvement by design (rule 6 vs 7)', async () => {
    expect(at(addDays(TODAY, -1)).verdict).toBe('stale');
    expect(at(addDays(TODAY, 1)).verdict).toBe('supported');
  });
});

describe('3. no verifier returns supported for an empty bundle', () => {
  const types: ClaimType[] = ['availability', 'timing', 'performance', 'security', 'social_proof', 'environmental'];
  const facts = fc.record(
    {
      value: fc.double({ min: 0, max: 1e6, noNaN: true }), unit: fc.constantFrom('x' as const, '%' as const), superlative: fc.boolean(), establishment: fc.boolean(),
      plus: fc.boolean(), numberToken: fc.string(), unitFamily: fc.constantFrom('teams' as const, 'rating' as const), unitWord: fc.string(), standard: fc.constantFrom('SOC 2', 'ISO 27001', 'HIPAA'),
      certified: fc.boolean(), universalScope: fc.boolean(),
      period: fc.constant({ start: '2027-02-01', end: '2027-02-28', label: 'February 2027' }),
      envKind: fc.constantFrom('generic' as const, 'neutrality' as const, 'future_target' as const), term: fc.string(),
    },
    { requiredKeys: [] },
  );
  it('holds for every claim type and arbitrary facts', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...types), facts, fc.option(fc.string(), { nil: null }), fc.boolean(), (type, f, subject, eu) => {
        const c = mkClaim(type, 'some claim text', subject, f);
        const r = VERIFIERS[type](c, bundle(), ctx([], { euConsumerFacing: eu }));
        return r.verdict !== 'supported' && verify(c, bundle(), ctx()).verdict !== 'supported';
      }),
      cfg,
    );
  });
});

describe('4. niceFloor', () => {
  it('niceFloor(v) <= v and v - niceFloor(v) < the rounding step', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 1e7, noNaN: true }), (v) => {
        const f = niceFloor(v);
        return f <= v && v - f < niceFloorStep(v) && (v < 10 ? f === v : true);
      }),
      cfg,
    );
  });
});

describe('5. anchors', () => {
  const seg = fc.record({ kind: fc.constantFrom('text', 'text', 'text', 'mention', 'status', 'hardBreak'), text: fc.stringMatching(/^[ab c]{0,14}$/) });
  const doc = fc.array(fc.record({ expand: fc.boolean(), segs: fc.array(seg, { minLength: 1, maxLength: 6 }) }), { minLength: 1, maxLength: 5 });
  const toAdf = (paras: Array<{ expand: boolean; segs: Array<{ kind: string; text: string }> }>) => ({
    type: 'doc',
    content: paras.map((p) => {
      const para = {
        type: 'paragraph',
        content: p.segs.map((s) =>
          s.kind === 'text' ? { type: 'text', text: s.text } : s.kind === 'mention' ? { type: 'mention', attrs: { text: `@${s.text || 'x'}` } } : s.kind === 'status' ? { type: 'status', attrs: { text: s.text || 'x' } } : { type: 'hardBreak' },
        ).filter((n) => n.type !== 'text' || (n as { text: string }).text.length > 0),
      };
      return p.expand ? { type: 'expand', content: [para] } : para;
    }),
  });

  it('the match_index-th occurrence overlaps the claim and there are exactly match_count occurrences', async () => {
    await fc.assert(
      fc.property(doc, fc.nat(), fc.nat(), (paras, a, b) => {
        const flat = flattenAdf(toAdf(paras));
        if (flat.text.length < 2) return true;
        const s = a % flat.text.length;
        const e = s + 1 + (b % (flat.text.length - s));
        const anchor = computeAnchor(flat, s, e);
        if (!anchor) return true;
        const { text: concat, offsets } = anchorableText(flat);
        const occ: number[] = [];
        for (let i = concat.indexOf(anchor.anchorText); i !== -1; i = concat.indexOf(anchor.anchorText, i + 1)) occ.push(i);
        if (occ.length !== anchor.matchCount || anchor.matchIndex >= occ.length) return false;
        // map the chosen occurrence back into the page text and check it overlaps the claim
        const p = occ[anchor.matchIndex];
        const span = [...offsets].reverse().find((o) => o.at <= p)!;
        const from = span.span.start + (p - span.at);
        return anchor.anchorText.length >= 8 && from < e && s < from + anchor.anchorText.length && flat.text.slice(from, from + anchor.anchorText.length) === anchor.anchorText;
      }),
      cfg,
    );
  });
});

// ---- 6 and 7 use the copy deck and random bundles ----
const BANNED = /\b(illegal|unlawful|false|lie|lying|guarantee[sd]?|compliant|safe to publish)\b|\bviolat/i;

function leaves(o: unknown, gen: (arity: number) => unknown[], out: string[]): void {
  if (typeof o === 'string') out.push(o);
  else if (typeof o === 'function') {
    const r = (o as (...a: unknown[]) => unknown)(...gen((o as { length: number }).length));
    if (typeof r === 'string') out.push(r);
  } else if (o && typeof o === 'object') for (const v of Object.values(o)) leaves(v, gen, out);
}

describe('6. banned words never appear in rendered copy', () => {
  const word = fc.stringMatching(/^[A-Za-z0-9 ]{0,12}$/).filter((s) => !BANNED.test(s));
  it('copy deck and reason templates, with random values', async () => {
    await fc.assert(
      fc.property(fc.array(fc.oneof(word, fc.integer({ min: 0, max: 99999 })), { minLength: 8, maxLength: 8 }), (vals) => {
        const out: string[] = [];
        leaves(copy, (n) => vals.slice(0, n), out);
        return out.length > 100 && out.every((s) => !BANNED.test(s));
      }),
      cfg,
    );
  });
  it('the banned-word check itself catches the words', async () => {
    for (const w of ['illegal', 'Unlawful', 'it is false', 'a lie', 'lying', 'violation', 'violates', 'compliant', 'guaranteed', 'safe to publish']) expect(BANNED.test(w), w).toBe(true);
    for (const w of ['applies', 'believe', 'Supported', 'compliance team']) expect(BANNED.test(w), w).toBe(false);
  });
  it('reasons from the verifiers on random evidence', async () => {
    const num = fc.integer({ min: 1, max: 5000 });
    await fc.assert(
      fc.property(num, num, fc.constantFrom('x', '%'), (m, c, unit) => {
        const bench = reg({ kind: 'benchmark', claimType: 'performance', title: 'B', subject: 'export', valueNum: m, valueUnit: 'x', versionTested: '3.1', asOf: '2024-01-01', valueText: 'than v3.0' });
        const r = verify(mkClaim('performance', `Exports ${c}${unit} faster`, 'Exports', { value: c, unit: unit as 'x' | '%' }), bundle({ register: [bench] }), ctx([ver('1', 'Acme 5.0', true, '2026-01-01')]));
        return !BANNED.test(`${r.reason} ${r.rewrite ?? ''} ${r.suggestion ?? ''}`) && VERDICTS.includes(r.verdict);
      }),
      cfg,
    );
  });
});

describe('7. rewrites use only numbers from the evidence and never exceed the evidence value', () => {
  const allowed = (b: Bundle): Set<number> => {
    const s = new Set<number>();
    const add = (t: string | null | undefined) => t && numbersIn(t).forEach((n) => s.add(n));
    for (const e of b.register) {
      if (e.valueNum !== null) {
        s.add(e.valueNum);
        s.add(niceFloor(e.valueNum));
      }
      add(e.versionTested);
      add(e.valueText);
      add(e.asOf?.slice(0, 4));
      add(e.validUntil?.slice(0, 4));
    }
    for (const v of b.versions) add(v.releaseDate?.slice(0, 4));
    return s;
  };

  it('social proof: the replacement number is niceFloor(measured) <= measured', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 2_000_000 }), (measured, extra) => {
        const claimed = measured + extra;
        const b = bundle({ register: [reg({ kind: 'metric', claimType: 'social_proof', title: 'T', valueNum: measured, valueUnit: 'teams', asOf: TODAY })] });
        const r = verify(mkClaim('social_proof', `Trusted by ${claimed}+ teams worldwide.`, 'teams', { value: claimed, plus: true, numberToken: `${claimed}+`, unitFamily: 'teams', unitWord: 'teams' }), b, ctx());
        const nums = numbersIn(r.rewrite ?? '');
        return r.rewrite !== undefined && nums.length === 1 && nums[0] <= measured && allowed(b).has(nums[0]);
      }),
      cfg,
    );
  });
  it('performance: every number in the rewrite comes from the benchmark', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 1.1, max: 50, noNaN: true }), fc.double({ min: 1, max: 99, noNaN: true }), fc.integer({ min: 1, max: 4 }), (measured0, claimed0, major) => {
        const measured = Math.round(measured0 * 10) / 10;
        const claimed = Math.round((measured + claimed0) * 10) / 10;
        const bench = reg({ kind: 'benchmark', claimType: 'performance', title: 'B', subject: 'export', valueNum: measured, valueUnit: 'x', versionTested: `${major}.2`, asOf: '2024-03-05', valueText: `than v${major}.0` });
        const b = bundle({ register: [bench] });
        const r = verify(mkClaim('performance', 'Exports run faster', 'Exports', { value: claimed, unit: 'x' }), b, ctx([ver('1', 'Acme 9.0', true, '2026-01-01')]));
        return r.rewrite !== undefined && numbersIn(r.rewrite).every((n) => allowed(b).has(n));
      }),
      cfg,
    );
  });
  it('availability and timing: only the release year appears', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 700 }), (days) => {
        const v = ver('1', 'Acme 4.2', false, addDays(TODAY, days));
        const b = bundle({ jiraItems: [item()], versions: [v] });
        const r = verify(mkClaim('availability', 'Smart Export is available now.', 'Smart Export'), b, ctx());
        return r.rewrite !== undefined && numbersIn(r.rewrite).every((n) => allowed(b).has(n));
      }),
      cfg,
    );
  });
  it('no rewrite for restricted or no_evidence', async () => {
    await fc.assert(
      fc.property(fc.constantFrom('availability', 'timing', 'performance', 'security', 'social_proof', 'environmental') as fc.Arbitrary<ClaimType>, (t) => {
        const r = verify(mkClaim(t, 'x', 'x', { envKind: 'neutrality' }), bundle(), ctx());
        return (r.verdict === 'restricted' || r.verdict === 'no_evidence') && r.rewrite === undefined;
      }),
      cfg,
    );
  });
});

