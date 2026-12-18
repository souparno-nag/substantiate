import { addMonths, daysInMonth, diffDays, firstDayOfMonth, fmtDate, lastDayOfMonth, MONTH_NAMES, parseISO, toISO } from './dates';
import type { Period } from './types';

// 9.4 "Periods": month names mean the next occurrence of that month (this month if it hasn't
// ended); Q1-Q4 and H1/H2 likewise unless a year is given; a year alone means that calendar
// year; full dates are inclusive.

const MONTH_ALT =
  'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec';
export const MONTH_RE_SRC = `(?:${MONTH_ALT})\\.?`;

function monthNumber(name: string): number {
  const k = name.toLowerCase().replace(/\.$/, '').slice(0, 3);
  return MONTH_NAMES.findIndex((m) => m.toLowerCase().startsWith(k)) + 1;
}

export interface PeriodMatch {
  period: Period;
  index: number;
  length: number;
}

interface Cand {
  index: number;
  length: number;
  build: (today: string) => Period | null;
}

const monthRange = (y: number, m: number): Period => ({
  start: firstDayOfMonth(y, m),
  end: lastDayOfMonth(y, m),
  label: `${MONTH_NAMES[m - 1]} ${y}`,
});

function quarterRange(y: number, q: number): Period {
  const m1 = (q - 1) * 3 + 1;
  return { start: firstDayOfMonth(y, m1), end: lastDayOfMonth(y, m1 + 2), label: `Q${q} ${y}` };
}
function halfRange(y: number, h: number): Period {
  const m1 = h === 1 ? 1 : 7;
  return { start: firstDayOfMonth(y, m1), end: lastDayOfMonth(y, m1 + 5), label: `H${h} ${y}` };
}
const yearRange = (y: number): Period => ({ start: `${y}-01-01`, end: `${y}-12-31`, label: String(y) });
const dayPeriod = (iso: string): Period => ({ start: iso, end: iso, label: fmtDate(iso) });

function todayParts(today: string) {
  const t = parseISO(today);
  if (!t) throw new Error(`Invalid today: ${today}`);
  return t;
}

export function findPeriod(text: string, today: string): PeriodMatch | null {
  const cands: Cand[] = [];
  const add = (re: RegExp, f: (m: RegExpExecArray) => ((today: string) => Period | null)): void => {
    const r = new RegExp(re.source, 'gi');
    let m: RegExpExecArray | null;
    while ((m = r.exec(text))) {
      const build = f(m);
      cands.push({ index: m.index, length: m[0].length, build });
      if (m[0].length === 0) r.lastIndex++;
    }
  };

  add(/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => () => {
    const iso = `${m[1]}-${m[2]}-${m[3]}`;
    return parseISO(iso) ? dayPeriod(iso) : null;
  });
  add(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_RE_SRC})(?:,?\\s+(\\d{4}))?\\b`), (m) => (today) =>
    dayInMonth(Number(m[1]), monthNumber(m[2]), m[3] ? Number(m[3]) : null, today),
  );
  add(new RegExp(`\\b(${MONTH_RE_SRC})\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`), (m) => (today) =>
    dayInMonth(Number(m[2]), monthNumber(m[1]), m[3] ? Number(m[3]) : null, today),
  );
  add(new RegExp(`\\b(${MONTH_RE_SRC})(?:,?\\s+(\\d{4}))?\\b`), (m) => (today) => {
    const t = todayParts(today);
    const mo = monthNumber(m[1]);
    if (m[2]) return monthRange(Number(m[2]), mo);
    return monthRange(mo >= t.m ? t.y : t.y + 1, mo);
  });
  add(/\bQ([1-4])(?:\s*(\d{4}))?\b/, (m) => (today) => {
    const t = todayParts(today);
    const q = Number(m[1]);
    if (m[2]) return quarterRange(Number(m[2]), q);
    const cur = quarterRange(t.y, q);
    return cur.end >= today ? cur : quarterRange(t.y + 1, q);
  });
  add(/\bH([12])(?:\s*(\d{4}))?\b/, (m) => (today) => {
    const t = todayParts(today);
    const h = Number(m[1]);
    if (m[2]) return halfRange(Number(m[2]), h);
    const cur = halfRange(t.y, h);
    return cur.end >= today ? cur : halfRange(t.y + 1, h);
  });
  add(/\b(next|this)\s+(month|quarter|year)\b/, (m) => (today) => {
    const t = todayParts(today);
    const next = m[1].toLowerCase() === 'next';
    if (m[2].toLowerCase() === 'month') {
      const iso = next ? addMonths(firstDayOfMonth(t.y, t.m), 1) : firstDayOfMonth(t.y, t.m);
      const p = parseISO(iso)!;
      return monthRange(p.y, p.m);
    }
    if (m[2].toLowerCase() === 'quarter') {
      const q = Math.floor((t.m - 1) / 3) + 1 + (next ? 1 : 0);
      return q > 4 ? quarterRange(t.y + 1, 1) : quarterRange(t.y, q);
    }
    return yearRange(next ? t.y + 1 : t.y);
  });
  add(/\b(20\d{2})\b/, (m) => () => yearRange(Number(m[1])));

  cands.sort((a, b) => a.index - b.index || b.length - a.length);
  for (const c of cands) {
    const p = c.build(today);
    if (p) return { period: p, index: c.index, length: c.length };
  }
  return null;
}

function dayInMonth(d: number, mo: number, y: number | null, today: string): Period | null {
  if (!mo) return null;
  const t = todayParts(today);
  const year = y ?? t.y;
  if (d < 1 || d > daysInMonth(year, mo)) return null;
  let iso = toISO({ y: year, m: mo, d });
  if (y === null && diffDays(today, iso) < 0) iso = toISO({ y: year + 1, m: mo, d: Math.min(d, daysInMonth(year + 1, mo)) });
  return dayPeriod(iso);
}

export function parsePeriod(text: string, today: string): Period | null {
  return findPeriod(text, today)?.period ?? null;
}
