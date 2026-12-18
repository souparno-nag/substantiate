// 9.5 Rewrites: deterministic templates that use only numbers, dates and names from the
// evidence bundle. No rewrite for `restricted` or `no_evidence` (callers simply don't produce one).

/** Rounds down to a "safe" public number (9.4 social proof). Below 10 the value itself. */
export function niceFloor(v: number): number {
  if (v < 10) return v;
  const step = v < 100 ? 10 : v < 1000 ? 50 : v < 10000 ? 500 : 1000;
  return Math.floor(v / step) * step;
}
export function niceFloorStep(v: number): number {
  return v < 10 ? 1 : v < 100 ? 10 : v < 1000 ? 50 : v < 10000 ? 500 : 1000;
}

/** 1234.5 -> "1,234.5"; 2.10 -> "2.1". */
export function fmtNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  const [int, frac] = String(rounded).split('.');
  const withCommas = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${withCommas}.${frac}` : withCommas;
}

/** "Exports" -> "exports", but "SOC" and "iOS" stay as written. */
export function decapitalise(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}
export function capitalise(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** All numeric tokens in a string, as numbers ("v3.8" -> 3.8, "1,000+" -> 1000). */
export function numbersIn(s: string): number[] {
  const out: number[] = [];
  const r = /\d[\d,]*(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = r.exec(s))) out.push(Number(m[0].replace(/,/g, '')));
  return out;
}

/** Replaces the first occurrence of the claimed number token. Null when it can't be found. */
export function replaceNumberToken(claimText: string, token: string, replacement: string): string | null {
  const i = claimText.indexOf(token);
  return i === -1 ? null : claimText.slice(0, i) + replacement + claimText.slice(i + token.length);
}
