import { timeCopy } from '../copy/strings';
import { fmtDate } from '../engine/dates';

// DATETIME columns hold UTC as "YYYY-MM-DD HH:MM:SS" (brief 8). `now` is always a parameter.

export function toDb(iso: string): string {
  return iso.replace('T', ' ').slice(0, 19);
}
export function fromDb(db: string | Date | null | undefined): string | null {
  if (!db) return null;
  if (db instanceof Date) return db.toISOString();
  const s = String(db);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T00:00:00.000Z`;
  return /Z$|[+-]\d{2}:\d{2}$/.test(s) ? new Date(s).toISOString() : new Date(`${s.replace(' ', 'T')}Z`).toISOString();
}

export function relativeTime(nowIso: string, thenIso: string | null): string {
  if (!thenIso) return '';
  const diff = Math.max(0, Date.parse(nowIso) - Date.parse(thenIso));
  const min = Math.floor(diff / 60000);
  if (min < 1) return timeCopy.justNow;
  if (min < 60) return timeCopy.minutesAgo(min);
  const h = Math.floor(min / 60);
  if (h < 24) return timeCopy.hoursAgo(h);
  return timeCopy.daysAgo(Math.floor(h / 24));
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day of an instant in the viewer's time zone (from the product context). A calendar date such as a
 * certificate's "valid until" is returned as it is: it has no time, so it must not shift. Without a usable
 * zone the UTC day is shown and labelled.
 */
export function localDate(iso: string, timeZone: string | null | undefined): string {
  if (CALENDAR_DATE.test(iso)) return fmtDate(iso);
  const at = new Date(iso);
  try {
    if (!timeZone) throw new Error('no zone');
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
    const get = (type: string) => parts.find((p) => p.type === type)!.value;
    return fmtDate(`${get('year')}-${get('month')}-${get('day')}`);
  } catch {
    return timeCopy.utcDate(fmtDate(at.toISOString().slice(0, 10)));
  }
}

/**
 * The "as of" date on an evidence line. A Jira line is stamped with the UTC day it was read, which is the day of
 * the check, so it follows the check's time into the viewer's zone. Other dates are left to localDate.
 */
export function evidenceAsOf(line: { source: string; asOf: string | null }, checkedAt: string, timeZone: string | null | undefined): string | null {
  if (!line.asOf) return null;
  if (line.source === 'jira' && line.asOf === checkedAt.slice(0, 10)) return localDate(checkedAt, timeZone);
  return localDate(line.asOf, timeZone);
}

/** Rejects when `p` takes longer than `ms`, so a slow call leaves time to answer another way. */
export async function withTimeout<T>(p: Promise<T>, ms?: number): Promise<T> {
  if (!ms) return p;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timed out')), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}
