import { describe, expect, it } from 'vitest';
import { extractFacts, normaliseStandard } from '../src/engine/facts';

const T = '2026-12-20';
describe('extractFacts: numbers and units come from code', () => {
  it('performance', () => {
    expect(extractFacts('performance', 'Exports run 2× faster than before.', T)).toMatchObject({ value: 2, unit: 'x', superlative: false, establishment: false });
    expect(extractFacts('performance', '40% faster sync', T)).toMatchObject({ value: 40, unit: '%' });
    expect(extractFacts('performance', 'The fastest editor', T).superlative).toBe(true);
    expect(extractFacts('performance', 'Our tests show 3x faster', T)).toMatchObject({ establishment: true, value: 3 });
  });
  it('social proof counts, suffixes and ratings', () => {
    expect(extractFacts('social_proof', 'Trusted by 500+ teams worldwide.', T)).toMatchObject({ value: 500, plus: true, numberToken: '500+', unitWord: 'teams', unitFamily: 'teams' });
    expect(extractFacts('social_proof', 'Used by 10k customers', T)).toMatchObject({ value: 10000, numberToken: '10k', unitWord: 'customers', unitFamily: 'organisations' });
    expect(extractFacts('social_proof', 'Loved by 2m users', T)).toMatchObject({ value: 2000000, unitFamily: 'people' });
    expect(extractFacts('social_proof', 'Used in 50 workspaces', T).unitFamily).toBe('teams');
    expect(extractFacts('social_proof', 'Join 1,250 developers', T).value).toBe(1250);
    expect(extractFacts('social_proof', 'Rated 4.8/5', T)).toMatchObject({ value: 4.8, unitFamily: 'rating' });
    expect(extractFacts('social_proof', '500+ teams', T)).toMatchObject({ value: 500, unitWord: 'teams' });
  });
  it('security standard and certified wording', () => {
    expect(extractFacts('security', 'Acme is SOC 2 certified', T)).toMatchObject({ standard: 'SOC 2', certified: true });
    expect(extractFacts('security', 'ISO/IEC 27001 report', T)).toMatchObject({ standard: 'ISO 27001', certified: false });
    expect(normaliseStandard('soc2')).toBe('SOC 2');
    expect(normaliseStandard('PCI-DSS')).toBe('PCI DSS');
  });
  it('availability universal scope', () => {
    expect(extractFacts('availability', 'available now on all plans', T).universalScope).toBe(true);
    expect(extractFacts('availability', 'live for every workspace', T).universalScope).toBe(true);
    expect(extractFacts('availability', 'available now for Pro', T).universalScope).toBe(false);
  });
  it('timing period', () => expect(extractFacts('timing', 'Smart Export is coming in February.', T).period?.label).toBe('February 2027'));
  it('environmental kind', () => {
    expect(extractFacts('environmental', 'carbon-neutral cloud', T)).toMatchObject({ envKind: 'neutrality', term: 'carbon-neutral' });
    expect(extractFacts('environmental', 'net zero by 2030', T).envKind).toBe('future_target');
    expect(extractFacts('environmental', 'eco-friendly', T).envKind).toBe('generic');
  });
});
