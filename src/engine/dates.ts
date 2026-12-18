// Civil-date arithmetic on ISO strings (YYYY-MM-DD), UTC. No clock, no Date objects:
// "today" is always a parameter (brief 9.3, 15).

export interface YMD {
  y: number;
  m: number;
  d: number;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_NAMES: readonly string[] = MONTHS;

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}
export function daysInMonth(y: number, m: number): number {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Accepts "YYYY-MM-DD" optionally followed by a time part. Returns null when invalid. */
export function parseISO(s: string): YMD | null {
  const mt = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(s.trim());
  if (!mt) return null;
  const y = Number(mt[1]);
  const m = Number(mt[2]);
  const d = Number(mt[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export function toISO(v: YMD): string {
  return `${pad(v.y, 4)}-${pad(v.m)}-${pad(v.d)}`;
}

/** Days since 1970-01-01 (Hinnant's algorithm). */
export function daysFromCivil(v: YMD): number {
  const y = v.m <= 2 ? v.y - 1 : v.y;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (v.m + (v.m > 2 ? -3 : 9)) + 2) / 5) + v.d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
export function civilFromDays(z0: number): YMD {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

function must(s: string): YMD {
  const v = parseISO(s);
  if (!v) throw new Error(`Invalid ISO date: ${s}`);
  return v;
}
export function normDate(s: string): string {
  return toISO(must(s));
}
export function addDays(iso: string, n: number): string {
  return toISO(civilFromDays(daysFromCivil(must(iso)) + n));
}
export function addMonths(iso: string, n: number): string {
  const v = must(iso);
  const idx = v.y * 12 + (v.m - 1) + n;
  const y = Math.floor(idx / 12);
  const m = (idx % 12 + 12) % 12 + 1;
  return toISO({ y, m, d: Math.min(v.d, daysInMonth(y, m)) });
}
/** b - a in days. */
export function diffDays(a: string, b: string): number {
  return daysFromCivil(must(b)) - daysFromCivil(must(a));
}
/** Whole months from a to b (never negative). */
export function monthsBetween(a: string, b: string): number {
  const x = must(a);
  const z = must(b);
  let n = (z.y - x.y) * 12 + (z.m - x.m);
  if (z.d < x.d) n -= 1;
  return Math.max(0, n);
}
export function lastDayOfMonth(y: number, m: number): string {
  return toISO({ y, m, d: daysInMonth(y, m) });
}
export function firstDayOfMonth(y: number, m: number): string {
  return toISO({ y, m, d: 1 });
}
/** Epoch milliseconds to an ISO date (UTC). */
export function epochMsToISO(ms: number): string {
  return toISO(civilFromDays(Math.floor(ms / 86400000)));
}

/** "12 Feb 2027" */
export function fmtDate(iso: string): string {
  const v = must(iso);
  return `${v.d} ${MONTHS[v.m - 1].slice(0, 3)} ${v.y}`;
}
/** "February 2027" */
export function fmtMonthYear(iso: string): string {
  const v = must(iso);
  return `${MONTHS[v.m - 1]} ${v.y}`;
}
/** "Oct 2025" */
export function fmtMonShortYear(iso: string): string {
  const v = must(iso);
  return `${MONTHS[v.m - 1].slice(0, 3)} ${v.y}`;
}
