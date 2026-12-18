import { describe, expect, it } from 'vitest';
import { bylineState } from '../src/shared/panel';
import { relativeTime, fromDb, toDb } from '../src/shared/time';

const NOW = '2026-12-20T12:00:00.000Z';
const base = { status: 'done' as const, counts: { ok: 2, attention: 0, not_supported: 0 }, finishedAt: '2026-12-20T10:00:00.000Z', pageChanged: false };

describe('byline title and tooltip (brief 11.2)', () => {
  it('never checked', () => {
    expect(bylineState({ ...base, status: null }, NOW)).toEqual({ title: 'Check claims', tooltip: "Check this page's claims against your evidence (not legal advice)" });
  });
  it('a failed first check looks like never checked', () => {
    expect(bylineState({ ...base, status: 'failed' }, NOW).title).toBe('Check claims');
  });
  it('checking (queued or running)', () => {
    expect(bylineState({ ...base, status: 'queued' }, NOW).title).toBe('Checking claims…');
    expect(bylineState({ ...base, status: 'running' }, NOW)).toEqual({ title: 'Checking claims…', tooltip: '' });
  });
  it('all supported, with the last checked time', () => {
    expect(bylineState(base, NOW)).toEqual({ title: 'Claims: all supported', tooltip: 'Last checked 2 h ago' });
  });
  it('attention only', () => {
    expect(bylineState({ ...base, counts: { ok: 1, attention: 2, not_supported: 0 } }, NOW).title).toBe('Claims: 2 need attention');
  });
  it('any not supported wins over attention, and counts only not supported', () => {
    expect(bylineState({ ...base, counts: { ok: 1, attention: 2, not_supported: 3 } }, NOW).title).toBe('Claims: 3 not supported');
  });
  it('page changed wins over every count', () => {
    expect(bylineState({ ...base, counts: { ok: 0, attention: 0, not_supported: 4 }, pageChanged: true }, NOW).title).toBe('Claims: page changed, check again');
  });
  it('a finished check with no claims is not "all supported"', () => {
    expect(bylineState({ ...base, counts: { ok: 0, attention: 0, not_supported: 0 } }, NOW).title).toBe('Claims: none found');
  });
});

describe('relative time and DB timestamps', () => {
  const at = (ms: number) => new Date(Date.parse(NOW) - ms).toISOString();
  it('buckets', () => {
    expect(relativeTime(NOW, at(20_000))).toBe('just now');
    expect(relativeTime(NOW, at(59 * 60_000))).toBe('59 min ago');
    expect(relativeTime(NOW, at(60 * 60_000))).toBe('1 h ago');
    expect(relativeTime(NOW, at(23 * 3600_000))).toBe('23 h ago');
    expect(relativeTime(NOW, at(48 * 3600_000))).toBe('2 days ago');
  });
  it('a time in the future counts as just now; null is empty', () => {
    expect(relativeTime(NOW, '2026-12-21T00:00:00.000Z')).toBe('just now');
    expect(relativeTime(NOW, null)).toBe('');
  });
  it('round-trips DATETIME strings as UTC', () => {
    expect(toDb('2026-12-20T10:05:09.123Z')).toBe('2026-12-20 10:05:09');
    expect(fromDb('2026-12-20 10:05:09')).toBe('2026-12-20T10:05:09.000Z');
    expect(fromDb(null)).toBeNull();
    expect(fromDb(new Date('2026-12-20T10:05:09Z'))).toBe('2026-12-20T10:05:09.000Z');
  });
});
