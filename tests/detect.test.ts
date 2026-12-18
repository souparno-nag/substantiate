import { describe, expect, it } from 'vitest';
import { flattenAdf } from '../src/engine/adf';
import { detectClaims, splitSentences, subjectBefore } from '../src/engine/detect';

const T = '2026-12-20';
const para = (...texts: string[]) => ({ type: 'doc', content: texts.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) });
const detect = (...texts: string[]) => detectClaims(flattenAdf(para(...texts)), { today: T, knownSubjects: ['Smart Export'] });
const types = (t: string) => detect(t).map((d) => d.claim.type);

describe('detectors (9.1)', () => {
  it.each([
    'Smart Export is available now.', 'Now available: Smart Export.', 'The editor is now live.', 'Search is live.', 'Dark mode is out now.',
    'Launched today: Smart Export.', 'Sync is generally available.', 'Now in GA: Smart Export.', 'You can now share notes.', 'Smart Export is here.',
  ])('availability: %s', (s) => expect(types(s)).toContain('availability'));

  it.each([
    'Smart Export is coming in February.', 'Launching by Q1.', 'Shipping in H2 2027.', 'Available in 2027.', 'Arriving next month.', 'Rolling out on 12 March 2027.',
    'Smart Export ships this quarter.', 'Coming from March.',
  ])('timing: %s', (s) => expect(types(s)).toContain('timing'));
  it('"coming soon" is not a timing claim', () => expect(types('Smart Export is coming soon.')).not.toContain('timing'));

  it.each([
    'Exports run 2× faster.', 'It is 3x faster.', '4 times faster than before.', '40% faster sync.', '25% fewer clicks.', 'The fastest editor.', '#1 in speed.',
    'Our tests show great results.', 'Studies confirm it.', 'Benchmarks prove it.',
  ])('performance: %s', (s) => expect(types(s)).toContain('performance'));

  it.each([
    'We are SOC 2 certified.', 'ISO 27001 certification achieved.', 'HIPAA compliant.', 'Our GDPR report is ready.', 'PCI DSS audited.', 'FedRAMP accredited.',
    'SOC 2 Type II attested.',
  ])('security: %s', (s) => expect(types(s)).toContain('security'));
  it('a standard without a certification keyword is not a claim', () => expect(types('We care about GDPR.')).not.toContain('security'));

  it.each([
    'Trusted by 500+ teams.', 'Used by 10k customers.', 'Join 2,000 developers.', 'Over 300 companies.', 'More than 1m users.', 'Rated 4.8/5 by users.', 'Scores 4.7 out of 5.', 'We have 4.6 stars.',
  ])('social proof: %s', (s) => expect(types(s)).toContain('social_proof'));

  it.each([
    'Built on our carbon-neutral cloud.', 'We are climate neutral.', 'Net zero by 2030.', 'Carbon negative hosting.', 'Zero emissions delivery.', 'An eco-friendly choice.',
    'A sustainable approach.', 'Good for the planet.',
  ])('environmental: %s', (s) => expect(types(s)).toContain('environmental'));
  it('ambiguous generic words need the LLM', () => {
    expect(detect('A green button.')[0].needsLlm).toBe(true);
    expect(detect('An eco-friendly choice.')[0].needsLlm).toBe(false);
  });
  it('"by 20xx" with an environmental term makes it a future target', () => {
    expect(detect('We reach net zero by 2030.')[0].claim.facts.envKind).toBe('future_target');
    expect(detect('We are carbon neutral.')[0].claim.facts.envKind).toBe('neutrality');
  });
  it('is case-insensitive', () => expect(types('SMART EXPORT IS AVAILABLE NOW.')).toContain('availability'));
  it('finds nothing in plain prose', () => expect(detect('We like notes. They help people think.')).toHaveLength(0));
});

describe('claim spans', () => {
  it('uses the whole sentence for a single-type sentence', () => {
    expect(detect('Intro line. Exports run 2× faster than before.')[0].claim.claimText).toBe('Exports run 2× faster than before.');
  });
  it('narrows to clauses when a sentence holds several claim types', () => {
    const d = detect('Trusted by 500+ teams, it runs 2x faster than before and is SOC 2 certified.');
    expect(d.map((x) => [x.claim.type, x.claim.claimText])).toEqual([
      ['social_proof', 'Trusted by 500+ teams'],
      ['performance', 'it runs 2x faster than before'],
      ['security', 'is SOC 2 certified.'],
    ]);
  });
  it('does not split numbers on their thousands comma', () => expect(detect('Join 1,000 developers today.')[0].claim.claimText).toBe('Join 1,000 developers today.'));
  it('caps claim_text at 200 characters and keeps the hit', () => {
    const long = `${'word '.repeat(60)}Exports run 2× faster than before${' word'.repeat(60)}.`;
    const c = detect(long)[0].claim;
    expect(c.claimText.length).toBeLessThanOrEqual(200);
    expect(c.claimText).toContain('2× faster');
  });
  it('claim offsets point at the claim text', () => {
    const flat = flattenAdf(para('One. Smart Export is available now on all plans.'));
    const c = detectClaims(flat, { today: T })[0].claim;
    expect(flat.text.slice(c.start, c.end)).toBe(c.claimText);
  });
  it('splitSentences keeps version numbers and decimals together', () => {
    const t = 'It ran on v3.8 vs v3.6. Rated 4.8/5 today.';
    expect(splitSentences(t, 0, t.length).map((s) => t.slice(s.start, s.end))).toEqual(['It ran on v3.8 vs v3.6.', 'Rated 4.8/5 today.']);
  });
});

describe('basic-mode subjects', () => {
  it('capitalised phrase before the trigger', () => {
    expect(subjectBefore('Smart Export is ', 16)).toBe('Smart Export');
    expect(subjectBefore('Exports run ', 12)).toBe('Exports');
    expect(subjectBefore('Today, Audit Log is now ', 24)).toBe('Audit Log');
  });
  it('pronouns are not subjects; falls back to known subjects', () => {
    expect(subjectBefore('It is ', 6)).toBeNull();
    expect(subjectBefore('The new smart export is now live', 24, ['Smart Export'])).toBe('Smart Export');
  });
  it('security subject is the standard and social proof the unit', () => {
    expect(detect('Acme Notes is SOC 2 certified.')[0].claim.subject).toBe('SOC 2');
    expect(detect('Trusted by 500+ teams.')[0].claim.subject).toBe('teams');
  });
});
