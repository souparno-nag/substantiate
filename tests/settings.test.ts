import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS, parseSettings, policyOf, validateSettings } from '../src/shared/settings';

describe('settings', () => {
  it('defaults match brief 8', () => {
    const s = parseSettings({});
    expect(s).toMatchObject({ regions: ['EU', 'US'], euConsumerFacing: true, benchmarkMaxAgeMonths: 12, metricMaxAgeDays: 90, certWarningDays: 30, dailyCheckCap: 200, maxPageChars: 20000, maxTextChars: 3000, llmModel: 'claude-haiku-5-5' });
    expect(s.evidenceProjects).toEqual([]);
    expect(s.legalProjectKey).toBeNull();
    expect(policyOf(s)).toEqual({ benchmarkMaxAgeMonths: 12, metricMaxAgeDays: 90, certWarningDays: 30 });
  });
  it('stored values override defaults; junk falls back', () => {
    const s = parseSettings({ regions: 'US', eu_consumer_facing: 'false', metric_max_age_days: '30', daily_check_cap: 'lots', evidence_projects: 'acme, web ,bad key', legal_project_key: 'leg' });
    expect(s.regions).toEqual(['US']);
    expect(s.euConsumerFacing).toBe(false);
    expect(s.metricMaxAgeDays).toBe(30);
    expect(s.dailyCheckCap).toBe(200);
    expect(s.evidenceProjects).toEqual(['ACME', 'WEB']);
    expect(s.legalProjectKey).toBe('LEG');
  });
  const good = { regions: 'EU, US', euConsumerFacing: true, benchmarkMaxAgeMonths: '12', metricMaxAgeDays: '90', certWarningDays: '30', evidenceProjects: 'ACME', legalProjectKey: 'LEG', dailyCheckCap: '200', maxPageChars: '20000', maxTextChars: '3000', llmModel: 'claude-haiku-5-5', companyName: 'Acme Notes' };
  it('accepts a good form and produces storable rows', () => {
    const r = validateSettings(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.rows).toMatchObject({ regions: 'EU,US', eu_consumer_facing: 'true', benchmark_max_age_months: '12', evidence_projects: 'ACME', legal_project_key: 'LEG', daily_check_cap: '200', company_name: 'Acme Notes' });
      expect(Object.keys(r.rows).sort()).toEqual(Object.keys(SETTING_DEFAULTS).sort());
    }
  });
  it('rejects out-of-range numbers, unknown regions, bad project keys and an empty model', () => {
    const r = validateSettings({ ...good, regions: 'MARS', benchmarkMaxAgeMonths: '0', dailyCheckCap: '1.5', maxTextChars: '99999', evidenceProjects: 'not a key', legalProjectKey: '1', llmModel: ' ' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['benchmarkMaxAgeMonths', 'dailyCheckCap', 'evidenceProjects', 'legalProjectKey', 'llmModel', 'maxTextChars', 'regions']);
  });
  it('an empty legal project and no evidence projects are fine (all visible)', () => {
    const r = validateSettings({ ...good, evidenceProjects: '', legalProjectKey: '' });
    expect(r.ok).toBe(true);
  });
  it('allows a cap of 0 (basic mode always)', () => {
    expect(validateSettings({ ...good, dailyCheckCap: '0' }).ok).toBe(true);
  });
});
