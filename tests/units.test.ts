import { describe, expect, it } from 'vitest';
import { addDays, addMonths, civilFromDays, daysFromCivil, diffDays, epochMsToISO, fmtDate, fmtMonShortYear, fmtMonthYear, monthsBetween, parseISO } from '../src/engine/dates';
import { claimHash, normaliseText, sha256Hex } from '../src/engine/hash';
import { decapitalise, fmtNum, niceFloor, numbersIn, replaceNumberToken } from '../src/engine/rewrite';
import { currentVersion, currentVersionByProject, majorOf, parseVersionNumber, pickBoundVersion } from '../src/engine/versions';
import { groupOf, summarise, verdictMeta } from '../src/engine/verdict';
import { VERDICTS } from '../src/engine/types';
import { ver } from './helpers/make';

describe('dates', () => {
  it('matches the brief 20.4 arithmetic for 2026-12-20', () => {
    expect(addDays('2026-12-20', -20)).toBe('2026-11-30');
    expect(addDays('2026-12-20', 200)).toBe('2027-07-08');
    expect(addDays('2026-12-20', -10)).toBe('2026-12-10');
    expect(addMonths('2026-12-20', -14)).toBe('2025-10-20');
    expect(addMonths('2027-02-12', 1)).toBe('2027-03-12');
    expect(addMonths('2026-12-20', 2)).toBe('2027-02-20');
  });
  it('clamps month ends and handles leap years', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });
  it('civil conversion round-trips and knows the epoch', () => {
    expect(daysFromCivil({ y: 1970, m: 1, d: 1 })).toBe(0);
    expect(epochMsToISO(1802476800000)).toBe('2027-02-13');
    for (const d of [-1000, 0, 365, 20000, 40000]) expect(daysFromCivil(civilFromDays(d))).toBe(d);
  });
  it('monthsBetween counts whole months', () => {
    expect(monthsBetween('2025-10-20', '2026-12-20')).toBe(14);
    expect(monthsBetween('2025-10-21', '2026-12-20')).toBe(13);
    expect(monthsBetween('2026-12-20', '2025-01-01')).toBe(0);
    expect(diffDays('2026-12-10', '2026-12-20')).toBe(10);
  });
  it('formats', () => {
    expect(fmtDate('2027-07-08')).toBe('8 Jul 2027');
    expect(fmtMonthYear('2027-02-12')).toBe('February 2027');
    expect(fmtMonShortYear('2025-10-20')).toBe('Oct 2025');
  });
  it('rejects invalid dates', () => {
    expect(parseISO('2027-02-30')).toBeNull();
    expect(parseISO('nope')).toBeNull();
    expect(parseISO('2027-02-12T10:00:00Z')).toEqual({ y: 2027, m: 2, d: 12 });
  });
});

describe('hash', () => {
  it('sha256 known vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('a'.repeat(1000))).toBe('41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3');
  });
  it('claim hash ignores case and punctuation but keeps numbers and type', () => {
    expect(claimHash('Trusted by 500+ teams!', 'social_proof')).toBe(claimHash('trusted by 500 teams', 'social_proof'));
    expect(claimHash('Trusted by 500 teams', 'social_proof')).not.toBe(claimHash('Trusted by 600 teams', 'social_proof'));
    expect(claimHash('x', 'timing')).not.toBe(claimHash('x', 'security'));
    expect(claimHash('x', 'timing')).toHaveLength(64);
    expect(normaliseText('  Smart,  Export! ')).toBe('smart export');
  });
});

describe('rewrite helpers', () => {
  it('niceFloor table (9.4)', () => {
    const t: Array<[number, number]> = [[0, 0], [4.6, 4.6], [9.99, 9.99], [10, 10], [37, 30], [99, 90], [100, 100], [412, 400], [449, 400], [450, 450], [999, 950], [1000, 1000], [4999, 4500], [9999, 9500], [10000, 10000], [12999, 12000], [412345, 412000]];
    for (const [v, want] of t) expect(niceFloor(v), String(v)).toBe(want);
  });
  it('formatting helpers', () => {
    expect(fmtNum(2.1)).toBe('2.1');
    expect(fmtNum(2)).toBe('2');
    expect(fmtNum(12345.5)).toBe('12,345.5');
    expect(decapitalise('Exports')).toBe('exports');
    expect(decapitalise('SOC 2')).toBe('SOC 2');
    expect(numbersIn('v3.8 and 1,000+ in 2025')).toEqual([3.8, 1000, 2025]);
    expect(replaceNumberToken('Trusted by 500+ teams', '500+', '400+')).toBe('Trusted by 400+ teams');
    expect(replaceNumberToken('Trusted', '500+', '400+')).toBeNull();
  });
});

describe('versions', () => {
  it('natural sort: 4.10 > 4.9 > 4.2', () => {
    const vs = [ver('1', 'Acme 4.2', true, null), ver('2', 'Acme 4.10', true, null), ver('3', 'Acme 4.9', true, null), ver('4', 'Acme 5.0', false, null)];
    expect(currentVersion(vs)).toEqual({ name: 'Acme 4.10', number: '4.10' });
  });
  it('skips names that do not parse, and unreleased ones', () => {
    expect(currentVersion([ver('1', 'Backlog', true, null), ver('2', 'Acme 1.0', false, null)])).toBeNull();
    expect(parseVersionNumber('Backlog')).toBeNull();
    expect(majorOf('Acme 12.1')).toBe(12);
  });
  it('per project', () => {
    const m = currentVersionByProject([ver('1', 'A 1.0', true, null, 'A'), ver('2', 'B 2.0', true, null, 'B')]);
    expect(m.A?.number).toBe('1.0');
    expect(m.B?.number).toBe('2.0');
  });
  it('pickBoundVersion: released first, otherwise the earliest by date, undated last', () => {
    expect(pickBoundVersion([])).toBeNull();
    expect(pickBoundVersion([ver('1', 'a 2', false, '2027-05-01'), ver('2', 'a 1', true, '2026-01-01')])?.id).toBe('2');
    expect(pickBoundVersion([ver('1', 'a 2', false, null), ver('2', 'a 3', false, '2027-05-01'), ver('3', 'a 4', false, '2027-04-01')])?.id).toBe('3');
  });
});

describe('verdict metadata (9.2)', () => {
  it('maps every verdict to a group, lozenge, icon and label', () => {
    expect(VERDICTS.map((v) => [v, verdictMeta(v).label, verdictMeta(v).group, verdictMeta(v).lozenge, verdictMeta(v).icon])).toEqual([
      ['supported', 'Supported', 'ok', 'success', 'check'],
      ['needs_qualifier', 'Needs qualifier', 'attention', 'moved', 'warning'],
      ['stale', 'Stale evidence', 'attention', 'moved', 'clock'],
      ['contradicted', 'Contradicted by evidence', 'not_supported', 'removed', 'cross'],
      ['no_evidence', 'No evidence found', 'not_supported', 'removed', 'question'],
      ['restricted', 'Restricted wording (EU)', 'not_supported', 'removed', 'block'],
    ]);
    expect(summarise(['supported', 'stale', 'restricted', 'no_evidence'])).toEqual({ ok: 1, attention: 1, not_supported: 2 });
    expect(groupOf('stale')).toBe('attention');
  });
});
