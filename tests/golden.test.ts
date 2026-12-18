// Golden tests: brief 20.4, test date 2026-12-20, three states, basic and AI extraction paths.
// Expectations are copied from the brief and must never be edited to make code pass.
import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import llmMock from './fixtures/llm-acme-mock.json';
import type { State } from './fixtures/bundles';
import { runPipeline } from './helpers/pipeline';
import { parseLlmArguments } from '../src/engine/extract';
import { summarise } from '../src/engine/verdict';

interface Expect {
  claimText: string;
  verdict: string;
  reason: string[]; // substrings that must all appear
  rewrite?: string;
  suggestion?: string;
}

const SAME_3_TO_7: Expect[] = [
  {
    claimText: 'Exports run 2× faster than before.',
    verdict: 'stale',
    reason: ['The benchmark is 14 months old (your limit is 12).'],
    rewrite: 'In our October 2025 benchmark on v3.8, exports ran 2.1× faster than v3.6.',
  },
  { claimText: 'Audit Log is now live for every workspace.', verdict: 'supported', reason: ['Release Acme 4.1 shipped on 30 Nov 2026.'] },
  {
    claimText: 'Acme Notes is SOC 2 certified.',
    verdict: 'needs_qualifier',
    reason: ['SOC 2 is an audit report (attestation), not a certification. Your SOC 2 Type II report is valid until 8 Jul 2027.'],
    rewrite: 'Acme Notes has a SOC 2 Type II report from an independent auditor.',
  },
  {
    claimText: 'Trusted by 500+ teams worldwide.',
    verdict: 'contradicted',
    reason: ['Your register says 412 teams as of 10 Dec 2026.'],
    rewrite: 'Trusted by 400+ teams worldwide.',
  },
  {
    claimText: 'Built on our carbon-neutral cloud.',
    verdict: 'restricted',
    reason: ['EU rules ban product claims of carbon or climate neutrality based on offsetting'],
    suggestion: 'Our EU data centres run on 100% renewable electricity (2026 audit)',
  },
];
const stale3 = (current: string): Expect => ({
  ...SAME_3_TO_7[0],
  reason: ['The benchmark is 14 months old (your limit is 12).', `ran on v3.8; the current release is ${current}`],
});

const TABLE: Record<State, Expect[]> = {
  initial: [
    {
      claimText: 'Smart Export is available now on all plans.',
      verdict: 'contradicted',
      reason: ["Release Acme 4.2 isn't released yet; it's planned for 12 Feb 2027."],
      rewrite: 'Smart Export is coming in February 2027.',
    },
    { claimText: 'Smart Export is coming in February.', verdict: 'supported', reason: ['Release Acme 4.2 is planned for 12 Feb 2027, within February 2027.'] },
    stale3('Acme 4.1'),
    ...SAME_3_TO_7.slice(1),
  ],
  moved: [
    {
      claimText: 'Smart Export is available now on all plans.',
      verdict: 'contradicted',
      reason: ["Release Acme 4.3 isn't released yet; it's planned for 12 Mar 2027."],
      rewrite: 'Smart Export is coming in March 2027.',
    },
    {
      claimText: 'Smart Export is coming in February.',
      verdict: 'contradicted',
      reason: ['Release Acme 4.3 is planned for 12 Mar 2027, after February 2027.'],
      rewrite: 'Smart Export is coming in March 2027.',
    },
    stale3('Acme 4.1'),
    ...SAME_3_TO_7.slice(1),
  ],
  released: [
    { claimText: 'Smart Export is available now on all plans.', verdict: 'supported', reason: ['Release Acme 4.3 shipped on 19 Dec 2026.'] },
    {
      claimText: 'Smart Export is coming in February.',
      verdict: 'stale',
      reason: ["Already released on 19 Dec 2026; say it's available now."],
      rewrite: 'Smart Export is available now.',
    },
    stale3('Acme 4.3'),
    ...SAME_3_TO_7.slice(1),
  ],
};

const llm = parseLlmArguments(llmMock.arguments);

describe.each([
  ['basic (detectors only)', 'basic' as const],
  ['AI path (mocked report_claims)', 'ai' as const],
])('golden 20.4: %s', (_name, mode) => {
  describe.each(['initial', 'moved', 'released'] as State[])('state: %s', (state) => {
    const rows = runPipeline(acmePage, state, mode, mode === 'ai' ? llm : undefined);
    const want = TABLE[state];

    it('finds exactly the seven claims, in page order', () => {
      expect(rows.map((r) => r.claim.claimText)).toEqual(want.map((w) => w.claimText));
    });

    it.each(want.map((w, i) => [i + 1, w] as const))('claim %i', (_i, w) => {
      const row = rows.find((r) => r.claim.claimText === w.claimText);
      expect(row, w.claimText).toBeDefined();
      const res = row!.result;
      expect(res.verdict).toBe(w.verdict);
      for (const s of w.reason) expect(res.reason).toContain(s);
      expect(res.rewrite).toBe(w.rewrite);
      if (w.suggestion) expect(res.suggestion).toContain(w.suggestion);
      else expect(res.suggestion).toBeUndefined();
    });
  });

  it('initial summary: 2 Supported, 2 Need attention, 3 Not supported', () => {
    const rows = runPipeline(acmePage, 'initial', mode, mode === 'ai' ? llm : undefined);
    expect(summarise(rows.map((r) => r.result.verdict))).toEqual({ ok: 2, attention: 2, not_supported: 3 });
  });
});

describe('AI path ignores unreliable LLM fields (docs/M1_NOTES.md)', () => {
  const rows = runPipeline(acmePage, 'initial', 'ai', llm);
  const byText = (t: string) => rows.find((r) => r.claim.claimText === t)!.claim;
  it('derives security and social-proof subjects in code, not from the LLM', () => {
    expect(byText('Acme Notes is SOC 2 certified.').subject).toBe('SOC 2');
    expect(byText('Trusted by 500+ teams worldwide.').subject).toBe('teams');
  });
  it('parses numbers and units from the claim text', () => {
    expect(byText('Exports run 2× faster than before.').facts).toMatchObject({ value: 2, unit: 'x' });
    expect(byText('Trusted by 500+ teams worldwide.').facts).toMatchObject({ value: 500, unitWord: 'teams', plus: true });
  });
  it('re-derives the period in code (the LLM gave a past year)', () => {
    expect(byText('Smart Export is coming in February.').facts.period).toMatchObject({ start: '2027-02-01', end: '2027-02-28', label: 'February 2027' });
  });
});
