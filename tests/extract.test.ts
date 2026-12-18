import { describe, expect, it } from 'vitest';
import spike2 from './fixtures/llm-spike2.json';
import { sampleParagraph } from '../src/copy/strings';
import { flattenAdf } from '../src/engine/adf';
import { buildExtractionText, buildSystemPrompt, extractClaims, MAX_CLAIMS, parseLlmArguments, REPORT_CLAIMS_TOOL, truncateFlat } from '../src/engine/extract';
import type { RawLlmClaim } from '../src/engine/extract';

const T = '2026-12-20';
const para = (...texts: string[]) => ({ type: 'doc', content: texts.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });
const flatOf = (...t: string[]) => flattenAdf(para(...t));
const raw = (o: Partial<RawLlmClaim> & { claim_text: string }): RawLlmClaim => ({ type: 'availability', confidence: 0.9, ...o });

describe('request pieces', () => {
  it('tool schema matches brief 10.2 and the prompt carries today', () => {
    expect(REPORT_CLAIMS_TOOL.function.name).toBe('report_claims');
    expect(REPORT_CLAIMS_TOOL.function.parameters.properties.claims.maxItems).toBe(40);
    expect(buildSystemPrompt(T)).toContain('Today is 2026-12-20.');
    expect(buildSystemPrompt(T)).not.toContain('{today}');
  });
  it('extraction text has title, page text and known subjects', () => {
    const t = buildExtractionText('Launch', flatOf('Hello there.'), ['Smart Export', 'Smart Export', 'Audit Log']);
    expect(t).toBe('Title: Launch\n\nHello there.\n\nKnown subjects: Smart Export; Audit Log');
  });
  it('truncateFlat cuts text, blocks and spans together', () => {
    const f = flatOf('First paragraph here.', 'Second paragraph here.');
    const { flat, truncated } = truncateFlat(f, 30);
    expect(truncated).toBe(true);
    expect(flat.text.length).toBe(30);
    expect(Math.max(...flat.blocks.map((b) => b.end))).toBeLessThanOrEqual(30);
    expect(Math.max(...flat.spans.map((s) => s.end))).toBeLessThanOrEqual(30);
    expect(truncateFlat(f, 10_000).truncated).toBe(false);
  });
});

describe('parseLlmArguments', () => {
  it('accepts a JSON string or an object (SDK typing differs from the brief)', () => {
    const o = { claims: [{ claim_text: 'abc def', type: 'availability', confidence: 0.8 }] };
    expect(parseLlmArguments(JSON.stringify(o))).toHaveLength(1);
    expect(parseLlmArguments(o)).toHaveLength(1);
  });
  it('drops malformed entries and survives garbage', () => {
    expect(parseLlmArguments('not json')).toEqual([]);
    expect(parseLlmArguments(null)).toEqual([]);
    expect(parseLlmArguments({ claims: [{ claim_text: 'x' }, { claim_text: 'ok text', type: 'bogus', confidence: 1 }, 5] })).toEqual([]);
  });
  it('clamps confidence', () => expect(parseLlmArguments({ claims: [{ claim_text: 'abc def', type: 'security', confidence: 7 }] })[0].confidence).toBe(1));
});

describe('spike 2 output (tests/fixtures/llm-spike2.json)', () => {
  const llm = parseLlmArguments(spike2.parsed);
  const flat = flattenAdf(para(sampleParagraph));
  const claims = extractClaims(flat, { mode: 'ai', today: T, llm, knownSubjects: ['Smart Export'] });
  it('keeps all four claims as exact substrings of the page text', () => {
    expect(claims).toHaveLength(4);
    for (const c of claims) expect(flat.text.slice(c.start, c.end)).toBe(c.claimText);
    expect(claims.map((c) => c.type)).toEqual(['availability', 'social_proof', 'performance', 'security']);
  });
  it('does not trust the LLM numbers/units or subjects for social proof and security', () => {
    const perf = claims.find((c) => c.type === 'performance')!;
    expect(perf.facts).toMatchObject({ value: 2, unit: 'x' });
    expect(claims.find((c) => c.type === 'social_proof')!.subject).toBe('teams');
    expect(claims.find((c) => c.type === 'security')!.subject).toBe('SOC 2');
  });
  it('flags universal scope from the claim text', () => expect(claims[0].facts.universalScope).toBe(true));
  it('records source "both" where a detector also hit', () => expect(claims.every((c) => c.source === 'both')).toBe(true));
});

describe('validation and merge (10.2)', () => {
  it('drops claim_text that is not in the page; falls back to a case-insensitive match', () => {
    const f = flatOf('Smart Export is available now.');
    const out = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Invented claim that is not there' })] });
    expect(out.every((c) => c.source !== 'llm')).toBe(true);
    const ci = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'smart export is available now.' })] });
    expect(ci[0].claimText).toBe('Smart Export is available now.');
  });
  it('drops confidence below 0.5 unless a detector also hit', () => {
    const f = flatOf('We offer great notes. Smart Export is available now.');
    const out = extractClaims(f, {
      mode: 'ai', today: T,
      llm: [raw({ claim_text: 'We offer great notes.', type: 'performance', confidence: 0.3 }), raw({ claim_text: 'Smart Export is available now.', confidence: 0.2 })],
    });
    expect(out.map((c) => c.claimText)).toEqual(['Smart Export is available now.']);
  });
  it('rejects claim_text outside 3-200 characters', () => {
    const f = flatOf('Hi.');
    expect(extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Hi' })] })).toHaveLength(0);
  });
  it('LLM subjects must appear in the text', () => {
    const f = flatOf('Smart Export is available now.');
    const c = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Smart Export is available now.', subject: 'Teleporter' })] })[0];
    expect(c.subject).toBe('Smart Export');
  });
  it('keeps detector hits the LLM missed (it cannot silently drop obvious claims)', () => {
    const f = flatOf('Smart Export is available now.', 'Acme Notes is SOC 2 certified.');
    const out = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Smart Export is available now.' })] });
    expect(out.map((c) => c.type)).toEqual(['availability', 'security']);
    expect(out[1].source).toBe('detector');
  });
  it('a duplicated claim text is located at successive occurrences', () => {
    const f = flatOf('Smart Export is available now.', 'Smart Export is available now.');
    const t = 'Smart Export is available now.';
    const out = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: t }), raw({ claim_text: t })] });
    expect(out.map((c) => c.start)).toEqual([0, t.length + 2]);
  });
  it('falls back to the LLM period when the code cannot read one', () => {
    const f = flatOf('Smart Export is coming soon after the summer break.');
    const c = extractClaims(f, {
      mode: 'ai', today: T,
      llm: [raw({ claim_text: 'Smart Export is coming soon after the summer break.', type: 'timing', period_start: '2027-06-21', period_end: '2027-09-22' })],
    })[0];
    expect(c.facts.period).toMatchObject({ start: '2027-06-21', end: '2027-09-22' });
  });
  it('caps at 40 claims', () => {
    const texts = Array.from({ length: 55 }, (_, i) => `Feature ${i} is available now.`);
    expect(extractClaims(flatOf(...texts), { mode: 'basic', today: T })).toHaveLength(MAX_CLAIMS);
  });
  it('ambiguous words (green) need the LLM at >= 0.6; others do not', () => {
    const f = flatOf('Our green button helps.', 'It is eco-friendly.');
    const none = extractClaims(f, { mode: 'ai', today: T, llm: [] });
    expect(none.map((c) => c.claimText)).toEqual(['It is eco-friendly.']);
    const weak = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Our green button helps.', type: 'environmental', env_kind: 'generic', confidence: 0.55 })] });
    expect(weak.map((c) => c.claimText)).toEqual(['It is eco-friendly.']);
    const ok = extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Our green button helps.', type: 'environmental', env_kind: 'generic', confidence: 0.8 })] });
    expect(ok.map((c) => c.claimText)).toEqual(['Our green button helps.', 'It is eco-friendly.']);
  });
  it('LLM environmental claims with no rule (specific or none) are dropped', () => {
    const f = flatOf('Our offices recycle paper.');
    expect(extractClaims(f, { mode: 'ai', today: T, llm: [raw({ claim_text: 'Our offices recycle paper.', type: 'environmental', env_kind: 'specific' })] })).toHaveLength(0);
  });
});

describe('basic mode', () => {
  it('uses detector hits only; only neutrality terms count for environmental', () => {
    const f = flatOf('Smart Export is available now.', 'An eco-friendly choice.', 'We are carbon neutral.', 'A green button.');
    const out = extractClaims(f, { mode: 'basic', today: T });
    expect(out.map((c) => c.type)).toEqual(['availability', 'environmental']);
    expect(out[1].claimText).toBe('We are carbon neutral.');
  });
});

describe('performance subject comes from the claim, not from a nearby feature (M2)', () => {
  const f = flatOf('Smart Export is available now on all plans.', 'Exports run 2× faster than before.');
  const subjectOf = (llmSubject: string) =>
    extractClaims(f, {
      mode: 'ai', today: T, knownSubjects: ['Smart Export'],
      llm: [raw({ claim_text: 'Exports run 2× faster than before.', type: 'performance', subject: llmSubject })],
    }).find((c) => c.type === 'performance')!.subject;
  it('ignores an LLM subject that is on the page but not in the claim sentence', () => {
    expect(subjectOf('Smart Export')).toBe(extractClaims(f, { mode: 'basic', today: T, knownSubjects: ['Smart Export'] }).find((c) => c.type === 'performance')!.subject);
    expect(subjectOf('Smart Export')).not.toBe('Smart Export');
  });
  it('keeps an LLM subject that appears in the claim sentence', () => {
    expect(subjectOf('Exports')).toBe('Exports');
  });
});
