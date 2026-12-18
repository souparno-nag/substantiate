import { computeAnchor } from './adf';
import { parseISO } from './dates';
import { detectClaims, splitSentences, subjectBefore, MAX_CLAIM_CHARS } from './detect';
import type { DetectedClaim } from './detect';
import { extractFacts, normaliseStandard } from './facts';
import { CLAIM_TYPES } from './types';
import type { Claim, ClaimType, EnvKind, FlatDoc, Period } from './types';

// 10.2 Extraction. This module builds the request pieces and validates and merges what comes
// back; it makes no LLM call (src/atlassian/llm.ts does). LLM output is never a verdict.

export const MAX_CLAIMS = 40;

export const REPORT_CLAIMS_TOOL = {
  type: 'function' as const,
  function: {
    name: 'report_claims',
    description: 'Report every checkable factual claim found in the text.',
    parameters: {
      type: 'object',
      properties: {
        claims: {
          type: 'array',
          maxItems: 40,
          items: {
            type: 'object',
            properties: {
              claim_text: { type: 'string', description: 'Exact substring of the input that states the claim, 3-200 characters, copied character for character.' },
              type: { type: 'string', enum: ['availability', 'timing', 'performance', 'security', 'social_proof', 'environmental'] },
              subject: { type: 'string', description: 'Feature, product or company the claim is about, as written. Empty if none.' },
              numbers: { type: 'array', items: { type: 'object', properties: { value: { type: 'number' }, unit: { type: 'string' } }, required: ['value', 'unit'] } },
              period_start: { type: 'string', description: 'ISO date for timing claims, else empty.' },
              period_end: { type: 'string', description: 'ISO date for timing claims, else empty.' },
              universal_scope: { type: 'boolean' },
              establishment: { type: 'boolean', description: 'True if the claim cites tests, studies or data.' },
              standard: { type: 'string', description: 'For security claims: SOC 2, ISO 27001, HIPAA, GDPR, PCI DSS, FedRAMP. Else empty.' },
              env_kind: { type: 'string', enum: ['generic', 'neutrality', 'future_target', 'specific', 'none'] },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
            },
            required: ['claim_text', 'type', 'confidence'],
          },
        },
      },
      required: ['claims'],
    },
  },
};

const SYSTEM =
  "You find checkable factual claims in marketing copy. Today is {today}. Report only these types: availability (something is available now), timing (it will be available by a date or period), performance (measurable speed, size, cost or a comparison, including 'tests show'), security (a security or privacy standard such as SOC 2 or ISO 27001), social_proof (counts of customers, users or teams; ratings), environmental (environmental or climate claims). Ignore opinions and vague praise. Copy claim_text exactly from the input. Resolve relative periods using today's date. Use only subjects that appear in the text. If unsure, give confidence below 0.5. Call report_claims once.";

export function buildSystemPrompt(today: string): string {
  return SYSTEM.replace('{today}', today);
}

/** Cuts a flat document to its first `max` characters, keeping blocks and spans consistent. */
export function truncateFlat(flat: FlatDoc, max: number): { flat: FlatDoc; truncated: boolean } {
  if (flat.text.length <= max) return { flat, truncated: false };
  return {
    truncated: true,
    flat: {
      text: flat.text.slice(0, max),
      blocks: flat.blocks.filter((b) => b.start < max).map((b) => ({ ...b, end: Math.min(b.end, max) })),
      spans: flat.spans.filter((s) => s.start < max).map((s) => ({ ...s, end: Math.min(s.end, max) })),
    },
  };
}

/** The user message: title, flattened text, then known subjects (at most 30 + register subjects). */
export function buildExtractionText(title: string, flat: FlatDoc, knownSubjects: string[] = []): string {
  const subjects = Array.from(new Set(knownSubjects.map((s) => s.trim()).filter(Boolean))).slice(0, 60);
  const tail = subjects.length ? `\n\nKnown subjects: ${subjects.join('; ')}` : '';
  return `Title: ${title}\n\n${flat.text}${tail}`;
}

// ---------- parsing ----------
export interface RawLlmClaim {
  claim_text: string;
  type: ClaimType;
  subject?: string;
  period_start?: string;
  period_end?: string;
  universal_scope?: boolean;
  establishment?: boolean;
  standard?: string;
  env_kind?: EnvKind;
  confidence: number;
}

/** Accepts the tool-call `arguments` as a JSON string or an object (the SDK types it as an object). */
export function parseLlmArguments(args: unknown): RawLlmClaim[] {
  let v: unknown = args;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  const list = (v as { claims?: unknown } | null)?.claims;
  if (!Array.isArray(list)) return [];
  const out: RawLlmClaim[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (typeof o.claim_text !== 'string' || !CLAIM_TYPES.includes(o.type as ClaimType)) continue;
    const confidence = typeof o.confidence === 'number' ? Math.min(1, Math.max(0, o.confidence)) : 0;
    const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : undefined);
    out.push({
      claim_text: o.claim_text,
      type: o.type as ClaimType,
      subject: s('subject'),
      period_start: s('period_start'),
      period_end: s('period_end'),
      universal_scope: typeof o.universal_scope === 'boolean' ? o.universal_scope : undefined,
      establishment: typeof o.establishment === 'boolean' ? o.establishment : undefined,
      standard: s('standard'),
      env_kind: ['generic', 'neutrality', 'future_target', 'specific', 'none'].includes(o.env_kind as string) ? (o.env_kind as EnvKind) : undefined,
      confidence,
    });
  }
  return out;
}

// ---------- merging ----------
export interface ExtractOptions {
  mode: 'ai' | 'basic';
  today: string;
  llm?: RawLlmClaim[];
  knownSubjects?: string[];
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

function locate(flat: FlatDoc, text: string, taken: Set<number>): { start: number; end: number } | null {
  const t = text.trim();
  if (t.length < 3 || t.length > MAX_CLAIM_CHARS) return null;
  let i = flat.text.indexOf(t);
  while (i !== -1 && taken.has(i)) i = flat.text.indexOf(t, i + 1);
  if (i !== -1) return { start: i, end: i + t.length };
  const hay = flat.text.toLowerCase();
  if (hay.length !== flat.text.length) return null;
  const needle = t.toLowerCase();
  i = hay.indexOf(needle);
  while (i !== -1 && taken.has(i)) i = hay.indexOf(needle, i + 1);
  return i === -1 ? null : { start: i, end: i + t.length };
}

function sentenceAt(flat: FlatDoc, start: number, end: number): { start: number; end: number } {
  for (const b of flat.blocks) {
    if (start >= b.start && start < b.end) {
      for (const s of splitSentences(flat.text, b.start, b.end)) if (start >= s.start && start < s.end) return { start: s.start, end: Math.max(s.end, end) };
    }
  }
  return { start, end };
}

function llmPeriod(raw: RawLlmClaim): Period | null {
  const a = raw.period_start ? parseISO(raw.period_start) : null;
  const b = raw.period_end ? parseISO(raw.period_end) : null;
  if (!a || !b) return null;
  const s = raw.period_start!.slice(0, 10);
  const e = raw.period_end!.slice(0, 10);
  if (e < s) return null;
  return { start: s, end: e, label: s === e ? s : `${s} to ${e}` };
}

export function extractClaims(flat: FlatDoc, opts: ExtractOptions): Claim[] {
  const known = opts.knownSubjects ?? [];
  const detected = detectClaims(flat, { today: opts.today, knownSubjects: known });

  if (opts.mode === 'basic') {
    // Basic mode: pattern-matched claims only; generic environmental words don't count.
    return detected
      .filter((d) => !d.genericEnv)
      .map((d) => d.claim)
      .slice(0, MAX_CLAIMS);
  }

  const lowerText = flat.text.toLowerCase();
  const taken = new Set<number>();
  const fromLlm: Array<{ claim: Claim; det: DetectedClaim | undefined }> = [];

  for (const raw of opts.llm ?? []) {
    const loc = locate(flat, raw.claim_text, taken);
    if (!loc) continue;
    const det = detected.find((d) => d.claim.type === raw.type && overlaps(d.claim, loc));
    if (raw.confidence < 0.5 && !det) continue;
    if (raw.type === 'environmental') {
      // Only generic, neutrality and future-target wording has a rule (9.4); the code's own term wins.
      const text = flat.text.slice(loc.start, loc.end);
      const f = extractFacts('environmental', text, opts.today);
      const kind = f.envKind ?? (raw.env_kind && raw.env_kind !== 'none' && raw.env_kind !== 'specific' ? raw.env_kind : undefined);
      if (!kind) continue;
    }
    taken.add(loc.start);

    const claimText = flat.text.slice(loc.start, loc.end);
    const facts = extractFacts(raw.type, claimText, opts.today);
    if (det) for (const [k, v] of Object.entries(det.claim.facts)) if ((facts as Record<string, unknown>)[k] === undefined) (facts as Record<string, unknown>)[k] = v;
    if (raw.universal_scope) facts.universalScope = true;
    if (raw.establishment) facts.establishment = true;
    if (raw.type === 'security' && !facts.standard && raw.standard) facts.standard = normaliseStandard(raw.standard) ?? undefined;
    if (raw.type === 'timing' && !facts.period) {
      const p = llmPeriod(raw);
      if (p) facts.period = p;
    }
    if (raw.type === 'environmental' && !facts.envKind && raw.env_kind) facts.envKind = raw.env_kind;

    const sent = sentenceAt(flat, loc.start, loc.end);
    const sentence = flat.text.slice(sent.start, sent.end);
    let subject: string | null = null;
    if (raw.type === 'security') subject = facts.standard ?? null;
    else if (raw.type === 'social_proof') subject = facts.unitWord ?? null;
    else if (raw.type !== 'environmental') {
      const given = raw.subject?.trim();
      // A performance claim is about what its own sentence names ("Exports run 2x faster"); a subject the
      // model took from elsewhere on the page ("Smart Export") would not match the benchmark (M2, brief 24).
      const inScope = raw.type === 'performance' ? sentence.toLowerCase() : lowerText;
      if (given && inScope.includes(given.toLowerCase())) subject = given;
      else subject = det?.claim.subject ?? subjectBefore(sentence, loc.start - sent.start, known);
    }
    fromLlm.push({
      det,
      claim: {
        claimText,
        sentence,
        start: loc.start,
        end: loc.end,
        type: raw.type,
        subject,
        facts,
        confidence: raw.confidence,
        source: det ? 'both' : 'llm',
        anchor: computeAnchor(flat, loc.start, loc.end),
      },
    });
  }

  // Drop LLM duplicates (same type, overlapping): keep the more confident one.
  const llmClaims: Claim[] = [];
  for (const c of [...fromLlm].map((x) => x.claim).sort((a, b) => b.confidence - a.confidence)) {
    if (!llmClaims.some((o) => o.type === c.type && overlaps(o, c))) llmClaims.push(c);
  }

  const all: Claim[] = [...llmClaims];
  for (const d of detected) {
    if (llmClaims.some((c) => c.type === d.claim.type && overlaps(c, d.claim))) continue;
    if (d.needsLlm) continue; // green / natural / responsible need the LLM's confirmation (>= 0.6), handled above
    all.push(d.claim);
  }
  // Ambiguous generic words confirmed by the LLM (confidence >= 0.6) are already in llmClaims;
  // LLM environmental claims below 0.6 that sit on an ambiguous word are removed here.
  const amb = detected.filter((d) => d.needsLlm);
  const result = all.filter((c) => {
    if (c.type !== 'environmental' || c.source === 'detector') return true;
    const onAmbiguous = amb.some((d) => overlaps(d.claim, c));
    return !onAmbiguous || c.confidence >= 0.6;
  });
  return result.sort((a, b) => a.start - b.start).slice(0, MAX_CLAIMS);
}
