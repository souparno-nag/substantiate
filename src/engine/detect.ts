import { computeAnchor } from './adf';
import { extractFacts, findStandard } from './facts';
import {
  AMBIGUOUS_GENERIC,
  AVAILABILITY,
  ENV_BY_YEAR,
  ENV_GENERIC,
  ENV_NEUTRALITY,
  PERF_ESTABLISHMENT,
  PERF_PERCENT,
  PERF_RATIO,
  PERF_SUPERLATIVE,
  re,
  SECURITY_KEYWORD,
  SOCIAL_COUNT,
  SOCIAL_RATING,
  STANDARDS,
  TIMING,
} from './patterns';
import type { Claim, ClaimType, EnvKind, FlatDoc } from './types';

// 9.1 regex detectors. They run alongside the LLM so basic mode works without it and the
// LLM can't silently drop obvious claims.

export const MAX_CLAIM_CHARS = 200;

export interface DetectedClaim {
  claim: Claim;
  hitStart: number;
  hitEnd: number;
  /** green / natural / responsible: kept only if the LLM also says environmental with confidence >= 0.6. */
  needsLlm: boolean;
  /** Generic wording (not neutrality): dropped in basic mode. */
  genericEnv: boolean;
}

interface Hit {
  type: ClaimType;
  s: number; // offsets in the sentence text
  e: number;
  needsLlm?: boolean;
  generic?: boolean;
}

export interface SentenceSpan {
  start: number;
  end: number;
}

/** Splits a block's range of the flat text into sentences (trimmed). */
export function splitSentences(text: string, from: number, to: number): SentenceSpan[] {
  const out: SentenceSpan[] = [];
  const block = text.slice(from, to);
  const cut = /[.!?]+(?=\s+[A-Z0-9"“(])|\n+/g;
  let last = 0;
  const push = (a: number, b: number): void => {
    let s = a;
    let e = b;
    while (s < e && /\s/.test(block[s])) s++;
    while (e > s && /\s/.test(block[e - 1])) e--;
    if (e > s) out.push({ start: from + s, end: from + e });
  };
  let m: RegExpExecArray | null;
  while ((m = cut.exec(block))) {
    const isNl = m[0].startsWith('\n');
    push(last, isNl ? m.index : m.index + m[0].length);
    last = m.index + m[0].length;
  }
  push(last, block.length);
  return out;
}

function findAll(pattern: RegExp, s: string): Array<{ s: number; e: number; m: RegExpExecArray }> {
  const r = re(pattern.source, 'gi');
  const out: Array<{ s: number; e: number; m: RegExpExecArray }> = [];
  let m: RegExpExecArray | null;
  while ((m = r.exec(s))) {
    out.push({ s: m.index, e: m.index + m[0].length, m });
    if (m[0].length === 0) r.lastIndex++;
  }
  return out;
}

function hitsIn(sentence: string): Hit[] {
  const hits: Hit[] = [];
  for (const h of findAll(AVAILABILITY, sentence)) hits.push({ type: 'availability', s: h.s, e: h.e });
  for (const h of findAll(TIMING, sentence)) hits.push({ type: 'timing', s: h.s, e: h.e });
  for (const p of [PERF_RATIO, PERF_PERCENT, PERF_SUPERLATIVE, PERF_ESTABLISHMENT]) {
    for (const h of findAll(p, sentence)) hits.push({ type: 'performance', s: h.s, e: h.e });
  }
  // Security: a standard near a certification keyword (60 characters either side).
  const kw = findAll(SECURITY_KEYWORD, sentence);
  for (const st of STANDARDS) {
    for (const h of findAll(st.re, sentence)) {
      const near = kw.find((k) => k.s - h.e <= 60 && h.s - k.e <= 60);
      if (near) hits.push({ type: 'security', s: Math.min(h.s, near.s), e: Math.max(h.e, near.e) });
    }
  }
  for (const h of findAll(SOCIAL_COUNT, sentence)) hits.push({ type: 'social_proof', s: h.s, e: h.e });
  for (const h of findAll(SOCIAL_RATING, sentence)) hits.push({ type: 'social_proof', s: h.s, e: h.e });
  const neu = findAll(ENV_NEUTRALITY, sentence);
  for (const h of neu) hits.push({ type: 'environmental', s: h.s, e: h.e });
  for (const h of findAll(ENV_GENERIC, sentence)) {
    if (neu.some((n) => h.s < n.e && n.s < h.e)) continue;
    hits.push({ type: 'environmental', s: h.s, e: h.e, generic: true, needsLlm: AMBIGUOUS_GENERIC.has(h.m[0].toLowerCase()) });
  }
  return hits;
}

/** Dedupe overlapping hits of the same type, merging their ranges. */
function mergeSameType(hits: Hit[]): Hit[] {
  const out: Hit[] = [];
  for (const h of [...hits].sort((a, b) => a.s - b.s)) {
    const prev = out.find((o) => o.type === h.type && h.s < o.e && o.s < h.e);
    if (prev) {
      prev.s = Math.min(prev.s, h.s);
      prev.e = Math.max(prev.e, h.e);
      prev.generic = prev.generic && h.generic;
      prev.needsLlm = prev.needsLlm && h.needsLlm;
    } else out.push({ ...h });
  }
  return out;
}

const CLAUSE_BREAK = /,(?!\d)|;|\s+(?:and|but)\s+/g;

function clauseAround(sentence: string, s: number, e: number): { a: number; b: number } {
  const cuts: Array<{ from: number; to: number }> = [];
  let m: RegExpExecArray | null;
  const r = new RegExp(CLAUSE_BREAK.source, 'g');
  while ((m = r.exec(sentence))) cuts.push({ from: m.index, to: m.index + m[0].length });
  let a = 0;
  let b = sentence.length;
  for (const c of cuts) {
    if (c.to <= s) a = c.to;
    else if (c.from >= e) {
      b = c.from;
      break;
    }
  }
  return { a, b: Math.max(b, e) };
}

function capSpan(sentence: string, a: number, b: number, s: number, e: number): { a: number; b: number } {
  if (b - a <= MAX_CLAIM_CHARS) return { a, b };
  const mid = Math.floor((s + e) / 2);
  let na = Math.max(a, mid - MAX_CLAIM_CHARS / 2);
  let nb = Math.min(b, na + MAX_CLAIM_CHARS);
  na = Math.max(a, nb - MAX_CLAIM_CHARS);
  // snap to word boundaries without losing the hit
  while (na > a && na < s && !/\s/.test(sentence[na - 1])) na++;
  while (nb < b && nb > e && !/\s/.test(sentence[nb])) nb--;
  return { a: Math.min(na, s), b: Math.max(nb, e) };
}

const PRONOUNS = new Set(['it', 'this', 'that', 'these', 'those', 'we', 'our', 'they', 'their', 'the', 'a', 'an', 'your', 'you', 'its', 'new']);

/** Basic-mode subject: the capitalised phrase before the trigger words, else the nearest known subject. */
export function subjectBefore(sentence: string, hitStart: number, knownSubjects: string[] = []): string | null {
  const tokens = sentence.slice(0, hitStart).trim().split(/\s+/).filter(Boolean);
  const isCap = (t: string) => /^[A-Z0-9]/.test(t.replace(/^["“'(]+/, ''));
  while (tokens.length && !isCap(tokens[tokens.length - 1])) tokens.pop();
  const phrase: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    if (!isCap(t)) break;
    const clean = t.replace(/^["“'(]+|["”')]+$/g, '');
    if (/[,;:]$/.test(clean)) {
      if (!phrase.length) phrase.unshift(clean.replace(/[,;:]+$/, ''));
      break;
    }
    phrase.unshift(clean);
  }
  while (phrase.length && PRONOUNS.has(phrase[0].toLowerCase())) phrase.shift();
  if (phrase.length) return phrase.join(' ');
  const lower = sentence.toLowerCase();
  const known = [...knownSubjects].filter((k) => k && lower.includes(k.toLowerCase())).sort((a, b) => b.length - a.length);
  return known[0] ?? null;
}

function subjectFor(type: ClaimType, sentence: string, hitStart: number, facts: ReturnType<typeof extractFacts>, known: string[]): string | null {
  switch (type) {
    case 'availability':
    case 'timing':
    case 'performance':
      return subjectBefore(sentence, hitStart, known);
    case 'security':
      return facts.standard ?? null;
    case 'social_proof':
      return facts.unitWord ?? null;
    default:
      return null;
  }
}

export interface DetectOptions {
  today: string;
  knownSubjects?: string[];
}

export function detectClaims(flat: FlatDoc, opts: DetectOptions): DetectedClaim[] {
  const out: DetectedClaim[] = [];
  const known = opts.knownSubjects ?? [];
  for (const block of flat.blocks) {
    for (const sp of splitSentences(flat.text, block.start, block.end)) {
      const sentence = flat.text.slice(sp.start, sp.end);
      const hits = mergeSameType(hitsIn(sentence));
      const types = new Set(hits.map((h) => h.type));
      for (const h of hits) {
        let a = 0;
        let b = sentence.length;
        if (types.size > 1) ({ a, b } = clauseAround(sentence, h.s, h.e));
        ({ a, b } = capSpan(sentence, a, b, h.s, h.e));
        let ca = a;
        let cb = b;
        while (ca < cb && /\s/.test(sentence[ca])) ca++;
        while (cb > ca && /\s/.test(sentence[cb - 1])) cb--;
        const claimText = sentence.slice(ca, cb);
        const facts = extractFacts(h.type, claimText, opts.today);
        // environmental: a "by 20xx" target anywhere in the sentence makes it a future claim
        if (h.type === 'environmental' && facts.envKind && facts.envKind !== 'future_target' && re(ENV_BY_YEAR.source, 'i').test(sentence)) {
          facts.envKind = 'future_target' as EnvKind;
        }
        if (h.type === 'security' && !facts.standard) facts.standard = findStandard(sentence) ?? undefined;
        const start = sp.start + ca;
        const end = sp.start + cb;
        out.push({
          claim: {
            claimText,
            sentence,
            start,
            end,
            type: h.type,
            subject: subjectFor(h.type, sentence, h.s, facts, known),
            facts,
            confidence: 1,
            source: 'detector',
            anchor: computeAnchor(flat, start, end),
          },
          hitStart: sp.start + h.s,
          hitEnd: sp.start + h.e,
          needsLlm: !!h.needsLlm,
          genericEnv: !!h.generic,
        });
      }
    }
  }
  return out.sort((x, y) => x.claim.start - y.claim.start);
}
