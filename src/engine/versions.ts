import type { CurrentVersion, JiraVersion } from './types';

/** "Acme 4.1" -> [4, 1]; names without digits don't parse (null). */
export function parseVersionNumber(name: string): number[] | null {
  const mt = /(\d+(?:\.\d+)*)/.exec(name);
  return mt ? mt[1].split('.').map(Number) : null;
}
export function versionNumberString(name: string): string | null {
  const mt = /(\d+(?:\.\d+)*)/.exec(name);
  return mt ? mt[1] : null;
}
export function majorOf(nameOrNumber: string): number | null {
  const p = parseVersionNumber(nameOrNumber);
  return p ? p[0] : null;
}
export function compareNumbers(a: number[], b: number[]): number {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** The project's current version: highest released version (natural sort), skipping names that don't parse. */
export function currentVersion(versions: JiraVersion[]): CurrentVersion | null {
  let best: { v: JiraVersion; n: number[] } | null = null;
  for (const v of versions) {
    if (!v.released) continue;
    const n = parseVersionNumber(v.name);
    if (!n) continue;
    if (!best || compareNumbers(n, best.n) > 0) best = { v, n };
  }
  return best ? { name: best.v.name, number: best.n.join('.') } : null;
}
export function currentVersionByProject(versions: JiraVersion[]): Record<string, CurrentVersion | null> {
  const out: Record<string, CurrentVersion | null> = {};
  const keys = Array.from(new Set(versions.map((v) => v.projectKey)));
  for (const k of keys) out[k] = currentVersion(versions.filter((v) => v.projectKey === k));
  return out;
}

/** 9.4: the released version if any, otherwise the earliest by release date (undated last). */
export function pickBoundVersion(versions: JiraVersion[]): JiraVersion | null {
  if (!versions.length) return null;
  const released = versions.filter((v) => v.released);
  if (released.length) {
    return [...released].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))[0];
  }
  return [...versions].sort((a, b) => {
    if (a.releaseDate && b.releaseDate) return a.releaseDate.localeCompare(b.releaseDate);
    if (a.releaseDate) return -1;
    if (b.releaseDate) return 1;
    return 0;
  })[0];
}
