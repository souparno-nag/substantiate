import { bindClaim, bundleFromBindings, tokens } from '../../src/engine/bind';
import { flattenAdf } from '../../src/engine/adf';
import { extractClaims } from '../../src/engine/extract';
import type { RawLlmClaim } from '../../src/engine/extract';
import { verify } from '../../src/engine/verify';
import { currentVersionByProject } from '../../src/engine/versions';
import type { Claim, Ctx, JiraItem, VerifyResult } from '../../src/engine/types';
import { acmeState, TODAY } from '../fixtures/bundles';
import type { State } from '../fixtures/bundles';

export function ctxFor(versions: Parameters<typeof currentVersionByProject>[0], over: Partial<Ctx> = {}): Ctx {
  return {
    today: TODAY,
    regions: ['EU', 'US'],
    euConsumerFacing: true,
    policy: { benchmarkMaxAgeMonths: 12, metricMaxAgeDays: 90, certWarningDays: 30 },
    currentVersionByProject: currentVersionByProject(versions),
    company: 'Acme Notes',
    ...over,
  };
}

/** Stand-in for the JQL `summary ~ "subject"` search: items whose summary contains all the subject's stemmed tokens. */
export function searchJira(subject: string, items: JiraItem[]): JiraItem[] {
  const want = tokens(subject);
  return items.filter((i) => want.length > 0 && want.every((t) => tokens(i.summary).includes(t))).slice(0, 5);
}

export interface Row {
  claim: Claim;
  result: VerifyResult;
}

export function runPipeline(adf: unknown, state: State, mode: 'basic' | 'ai', llm?: RawLlmClaim[]): Row[] {
  const flat = flattenAdf(adf);
  const pool = acmeState(state);
  const claims = extractClaims(flat, { mode, today: TODAY, llm, knownSubjects: ['Smart Export', 'Audit Log'] });
  const ctx = ctxFor(pool.versions);
  return claims.map((claim) => {
    const b = bindClaim(claim, {
      jiraCandidates: claim.subject ? searchJira(claim.subject, pool.items) : [],
      register: pool.register,
    });
    return { claim, result: verify(claim, bundleFromBindings(b.bindings, pool), ctx) };
  });
}
