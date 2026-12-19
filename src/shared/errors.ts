/**
 * A log line for a caught error: its name and error codes only. Messages are left out on purpose, because a
 * database or REST message can quote page text (brief 6.10).
 */
export function describeError(e: unknown): string {
  if (!(e instanceof Error)) return 'error';
  const x = e as Error & { code?: unknown; debug?: { code?: unknown; errno?: unknown }; context?: { debug?: { code?: unknown; errno?: unknown } }; status?: unknown };
  const debug = x.debug ?? x.context?.debug;
  const safe = (v: unknown): string | null => (typeof v === 'number' || (typeof v === 'string' && /^[A-Z0-9_]{1,60}$/.test(v)) ? String(v) : null);
  return [e.name, safe(x.code), safe(debug?.code), safe(debug?.errno), safe(x.status)].filter(Boolean).join(' ');
}
