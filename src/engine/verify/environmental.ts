import { reasons } from '../../copy/strings';
import type { Bundle, Claim, Ctx, RegisterEntry, VerifyResult } from '../types';
import { latestByAsOf, registerLine } from './common';

// 9.4 Environmental. EU rules apply when `regions` includes EU; the restricted verdicts also need euConsumerFacing.
export function verifyEnvironmental(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const env = bundle.register.filter((e) => e.claimType === 'environmental');
  const flagged = (flag: string): RegisterEntry[] => env.filter((e) => e.flags.includes(flag));
  const euStrict = ctx.regions.includes('EU') && ctx.euConsumerFacing;
  const kind = claim.facts.envKind ?? 'generic';
  const term = claim.facts.term ?? '';

  // 4. suggestion: a specific, verified environmental fact from the register (never an automatic rewrite)
  const fact = latestByAsOf(env.filter((e) => (e.kind === 'note' || e.kind === 'metric') && !!e.valueText));
  const withSuggestion = (r: VerifyResult): VerifyResult => (fact && r.verdict !== 'supported' ? { ...r, suggestion: reasons.environmental.suggestion(fact.valueText ?? '') } : r);

  if (kind === 'future_target') {
    // 3. future target
    const plan = flagged('plan');
    const verified = env.filter((e) => e.flags.includes('plan') && e.flags.includes('independent_verification'));
    if (verified.length) {
      return { verdict: 'supported', reason: reasons.environmental.futureSupported(verified[0].title), evidenceLines: verified.map(registerLine) };
    }
    if (plan.length) return withSuggestion({ verdict: 'needs_qualifier', reason: reasons.environmental.futurePlanOnly(), evidenceLines: plan.map(registerLine) });
    return withSuggestion({ verdict: 'no_evidence', reason: reasons.environmental.futureNone(), evidenceLines: [] });
  }

  if (kind === 'neutrality') {
    // 1. neutrality term
    const notOffset = flagged('not_offset_based');
    if (euStrict && !notOffset.length) return withSuggestion({ verdict: 'restricted', reason: reasons.environmental.neutralityBanned(), evidenceLines: [] });
    if (notOffset.length) return withSuggestion({ verdict: 'needs_qualifier', reason: reasons.environmental.neutralityDocumented(), evidenceLines: notOffset.map(registerLine) });
    return withSuggestion({ verdict: 'needs_qualifier', reason: reasons.environmental.broad(), evidenceLines: [] });
  }

  // 2. generic term
  if (euStrict) {
    const excellent = flagged('recognised_excellence');
    if (excellent.length && !/^(sustainable|responsible)$/i.test(term)) {
      return withSuggestion({ verdict: 'needs_qualifier', reason: reasons.environmental.genericSpecific(excellent[0].title), evidenceLines: excellent.map(registerLine) });
    }
    return withSuggestion({ verdict: 'restricted', reason: reasons.environmental.genericRestricted(), evidenceLines: [] });
  }
  return withSuggestion({ verdict: 'needs_qualifier', reason: reasons.environmental.broad(), evidenceLines: [] });
}
