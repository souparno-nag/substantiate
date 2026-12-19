import { describe, expect, it } from 'vitest';
import { EMPTY_FORM, formFromEntry, parseLink, validateEvidence } from '../src/shared/evidenceForm';
import { register } from './fixtures/bundles';

const good = { ...EMPTY_FORM, kind: 'metric', claimType: 'social_proof', title: 'Active customer teams', value: '1,412', unit: 'teams', asOf: '2026-12-10' };

describe('evidence form', () => {
  it('accepts a metric and normalises numbers and empties', () => {
    const r = validateEvidence(good);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ kind: 'metric', claimType: 'social_proof', valueNum: 1412, valueUnit: 'teams', asOf: '2026-12-10', subject: null, validUntil: null, flags: [], sourceUrl: null, confluencePageId: null });
  });
  it('requires kind, claim type and title', () => {
    const r = validateEvidence({ ...EMPTY_FORM });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['claimType', 'kind', 'title']);
  });
  it('a count needs a value and a unit, a benchmark needs a value, a certificate needs a standard', () => {
    const metric = validateEvidence({ ...good, value: '', unit: '' });
    expect(!metric.ok && Object.keys(metric.errors).sort()).toEqual(['unit', 'value']);
    const bench = validateEvidence({ ...good, kind: 'benchmark', claimType: 'performance', value: '' });
    expect(!bench.ok && !!bench.errors.value).toBe(true);
    const cert = validateEvidence({ ...good, kind: 'certificate', claimType: 'security', value: '', unit: '' });
    expect(!cert.ok && Object.keys(cert.errors)).toEqual(['standard']);
    expect(validateEvidence({ ...good, kind: 'note', claimType: 'environmental', value: '', unit: '' }).ok).toBe(true);
  });
  it('rejects a non-number, impossible dates, long text and a bad link', () => {
    const r = validateEvidence({ ...good, value: 'lots', asOf: '2026-02-30', validUntil: 'next year', title: 'x'.repeat(256), link: 'javascript:alert(1)' });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['asOf', 'link', 'title', 'validUntil', 'value']);
  });
  it('keeps only known flags', () => {
    const r = validateEvidence({ ...good, flags: ['plan', 'bogus'] });
    expect(r.ok && r.value.flags).toEqual(['plan']);
  });
});

describe('link or Confluence page', () => {
  it('reads a page id from a Confluence URL, or takes a bare id', () => {
    expect(parseLink('https://x.atlassian.net/wiki/spaces/MD/pages/12345/Title')).toEqual({ sourceUrl: 'https://x.atlassian.net/wiki/spaces/MD/pages/12345/Title', confluencePageId: '12345' });
    expect(parseLink('12345')).toEqual({ sourceUrl: null, confluencePageId: '12345' });
    expect(parseLink('https://example.com/report.pdf')).toEqual({ sourceUrl: 'https://example.com/report.pdf', confluencePageId: null });
    expect(parseLink('  ')).toEqual({ sourceUrl: null, confluencePageId: null });
    expect(parseLink('not a link')).toBeNull();
  });
});

describe('editing keeps what was there', () => {
  it('a form made from an entry validates back to the same values', () => {
    for (const e of register) {
      const r = validateEvidence(formFromEntry({ ...e, confluencePageId: null }));
      expect(r.ok, e.title).toBe(true);
      if (r.ok) expect(r.value).toMatchObject({ kind: e.kind, claimType: e.claimType, title: e.title, valueNum: e.valueNum, valueUnit: e.valueUnit, asOf: e.asOf, validUntil: e.validUntil, sourceUrl: e.sourceUrl, valueText: e.valueText, versionTested: e.versionTested, standard: e.standard });
    }
  });
  it('a page id without a URL survives an edit', () => {
    const r = validateEvidence(formFromEntry({ ...register[0], sourceUrl: null, confluencePageId: '777' }));
    expect(r.ok && r.value.confluencePageId).toBe('777');
  });
});
