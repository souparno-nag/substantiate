import type { ClaimType, EnvKind, Facts } from './types';
import { findPeriod } from './periods';
import {
  CERTIFIED,
  COUNT_UNIT_WORDS,
  ENV_BY_YEAR,
  ENV_GENERIC,
  ENV_NEUTRALITY,
  PERF_ESTABLISHMENT,
  PERF_PERCENT,
  PERF_RATIO,
  PERF_SUPERLATIVE,
  re,
  SOCIAL_COUNT,
  SOCIAL_RATING,
  STANDARDS,
  TIMING,
  UNIVERSAL_SCOPE,
} from './patterns';

// Numbers, units, standards and scopes are always parsed from claim_text in code. The LLM's
// `numbers` field is not trusted (docs/M1_NOTES.md: it returned "x speed improvement").

export function normaliseStandard(s: string): string | null {
  for (const st of STANDARDS) if (re(st.re.source, 'i').test(s)) return st.name;
  return null;
}

export function findStandard(text: string): string | null {
  let best: { at: number; name: string } | null = null;
  for (const st of STANDARDS) {
    const m = re(st.re.source, 'i').exec(text);
    if (m && (!best || m.index < best.at)) best = { at: m.index, name: st.name };
  }
  return best ? best.name : null;
}

function parseCount(tokenRaw: string): { value: number; plus: boolean; token: string } {
  const token = tokenRaw.trim();
  const plus = token.endsWith('+');
  const m = /^([\d,]*\.?\d+)\s?([km])?/i.exec(token.replace(/\+$/, ''));
  const base = m ? Number(m[1].replace(/,/g, '')) : NaN;
  const mult = m?.[2] ? (m[2].toLowerCase() === 'k' ? 1e3 : 1e6) : 1;
  return { value: base * mult, plus, token };
}

export function singularUnit(w: string): string {
  return w.toLowerCase().replace(/organizations/, 'organisations');
}

/** Social-proof unit families (brief 9.4): a count only matches a metric in the same family. */
export type UnitFamily = 'teams' | 'organisations' | 'people' | 'rating';
const FAMILY: Record<string, UnitFamily> = {
  teams: 'teams', team: 'teams', workspaces: 'teams', workspace: 'teams',
  customers: 'organisations', customer: 'organisations', companies: 'organisations', company: 'organisations', businesses: 'organisations', business: 'organisations',
  organisations: 'organisations', organisation: 'organisations', organizations: 'organisations', organization: 'organisations', brands: 'organisations', brand: 'organisations',
  users: 'people', user: 'people', developers: 'people', developer: 'people', people: 'people', members: 'people', member: 'people',
  rating: 'rating', ratings: 'rating', stars: 'rating', star: 'rating',
};
export function unitFamilyOf(unit: string | null | undefined): UnitFamily | null {
  return FAMILY[(unit ?? '').trim().toLowerCase()] ?? null;
}

export function envTermAndKind(text: string): { term: string; kind: EnvKind } | null {
  const neu = re(ENV_NEUTRALITY.source, 'i').exec(text);
  const gen = re(ENV_GENERIC.source, 'i').exec(text);
  const hit = neu ?? gen;
  if (!hit) return null;
  const future = re(ENV_BY_YEAR.source, 'i').test(text);
  return { term: hit[0].toLowerCase(), kind: future ? 'future_target' : neu ? 'neutrality' : 'generic' };
}

export function extractFacts(type: ClaimType, claimText: string, today: string): Facts {
  const f: Facts = {};
  switch (type) {
    case 'availability':
      f.universalScope = re(UNIVERSAL_SCOPE.source, 'i').test(claimText);
      break;
    case 'timing': {
      const trig = re(TIMING.source, 'i').exec(claimText);
      const from = trig ? claimText.slice(trig.index + 1) : claimText;
      const p = findPeriod(from, today);
      if (p) f.period = p.period;
      break;
    }
    case 'performance': {
      const r = re(PERF_RATIO.source, 'i').exec(claimText);
      const p = re(PERF_PERCENT.source, 'i').exec(claimText);
      if (r) {
        f.value = Number(r[1]);
        f.unit = 'x';
      } else if (p) {
        f.value = Number(p[1]);
        f.unit = '%';
      }
      f.superlative = re(PERF_SUPERLATIVE.source, 'i').test(claimText);
      f.establishment = re(PERF_ESTABLISHMENT.source, 'i').test(claimText);
      break;
    }
    case 'security': {
      const s = findStandard(claimText);
      if (s) f.standard = s;
      f.certified = re(CERTIFIED.source, 'i').test(claimText);
      break;
    }
    case 'social_proof': {
      const c = re(SOCIAL_COUNT.source, 'i').exec(claimText);
      if (c) {
        const n = parseCount(c[1]);
        f.value = n.value;
        f.plus = n.plus;
        f.numberToken = n.token;
        f.unitWord = singularUnit(c[2]);
        f.unitFamily = unitFamilyOf(f.unitWord) ?? undefined;
        break;
      }
      const r = re(SOCIAL_RATING.source, 'i').exec(claimText);
      if (r) {
        f.value = Number(r[1]);
        f.numberToken = r[1];
        f.unitFamily = 'rating';
        f.unitWord = 'rating';
        break;
      }
      // A bare count near a unit word (e.g. an LLM span without the lead-in phrase).
      const bare = re(`(\\d[\\d,]*(?:\\.\\d+)?\\s?[km]?\\+?)\\s*(${COUNT_UNIT_WORDS.join('|')})\\b`, 'i').exec(claimText);
      if (bare) {
        const n = parseCount(bare[1]);
        f.value = n.value;
        f.plus = n.plus;
        f.numberToken = n.token;
        f.unitWord = singularUnit(bare[2]);
        f.unitFamily = unitFamilyOf(f.unitWord) ?? undefined;
      }
      break;
    }
    case 'environmental': {
      const e = envTermAndKind(claimText);
      if (e) {
        f.envKind = e.kind;
        f.term = e.term;
      }
      break;
    }
  }
  return f;
}
