import { describe, expect, it } from 'vitest';
import { parsePeriod } from '../src/engine/periods';

const T = '2026-12-20';
const p = (s: string, today = T) => parsePeriod(s, today);

describe('parsePeriod', () => {
  it('month name: next occurrence', () => {
    expect(p('coming in February')).toEqual({ start: '2027-02-01', end: '2027-02-28', label: 'February 2027' });
    expect(p('in March')?.start).toBe('2027-03-01');
  });
  it('this month if it has not ended', () => {
    expect(p('by December')).toEqual({ start: '2026-12-01', end: '2026-12-31', label: 'December 2026' });
    expect(p('in January')?.start).toBe('2027-01-01');
  });
  it('month with explicit year', () => expect(p('February 2028')).toEqual({ start: '2028-02-01', end: '2028-02-29', label: 'February 2028' }));
  it('quarters and halves', () => {
    expect(p('by Q1')).toEqual({ start: '2027-01-01', end: '2027-03-31', label: 'Q1 2027' });
    expect(p('Q4')).toEqual({ start: '2026-10-01', end: '2026-12-31', label: 'Q4 2026' });
    expect(p('Q3 2027')?.end).toBe('2027-09-30');
    expect(p('H1')).toEqual({ start: '2027-01-01', end: '2027-06-30', label: 'H1 2027' });
    expect(p('H2')?.label).toBe('H2 2026');
  });
  it('a year alone is that calendar year', () => expect(p('in 2027')).toEqual({ start: '2027-01-01', end: '2027-12-31', label: '2027' }));
  it('full dates are inclusive single days', () => {
    expect(p('on 2027-02-12')).toEqual({ start: '2027-02-12', end: '2027-02-12', label: '12 Feb 2027' });
    expect(p('on 12 March 2027')?.start).toBe('2027-03-12');
    expect(p('on March 12, 2027')?.start).toBe('2027-03-12');
    expect(p('on March 12')?.start).toBe('2027-03-12');
  });
  it('relative phrases', () => {
    expect(p('next month')).toEqual({ start: '2027-01-01', end: '2027-01-31', label: 'January 2027' });
    expect(p('next quarter')?.label).toBe('Q1 2027');
    expect(p('this quarter')?.label).toBe('Q4 2026');
    expect(p('next year')?.label).toBe('2027');
  });
  it('returns null when there is no period', () => {
    expect(p('coming soon')).toBeNull();
    expect(p('')).toBeNull();
  });
});
