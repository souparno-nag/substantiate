import { timeCopy } from '../copy/strings';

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
