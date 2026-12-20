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

/**
 * The platform's "this user hasn't granted access yet" error. It must reach the platform, which then shows the
 * person its consent prompt, so no catch block may turn it into an ordinary failure.
 */
export const isConsentError = (e: unknown): boolean => e instanceof Error && e.name === 'NEEDS_AUTHENTICATION_ERR';

/** For `.catch(orConsent(x))`: the fallback for ordinary errors, the consent error passed on. */
export const orConsent =
  <T>(fallback: T) =>
  (e: unknown): T => {
    if (isConsentError(e)) throw e;
    return fallback;
  };
