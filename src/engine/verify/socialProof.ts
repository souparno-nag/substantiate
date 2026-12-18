import { reasons, rewrites } from '../../copy/strings';
import { diffDays, fmtDate, fmtMonthYear } from '../dates';
import { fmtNum, niceFloor, replaceNumberToken } from '../rewrite';
import type { Bundle, Claim, Ctx, VerifyResult } from '../types';
import { latestByAsOf, registerLine } from './common';

// 9.4 Social proof.
export function verifySocialProof(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const unit = claim.facts.unitWord ?? 'customer';
  const metric = latestByAsOf(bundle.register.filter((e) => e.kind === 'metric'));
  // 1. no matching metric
  if (!metric || metric.valueNum === null) return { verdict: 'no_evidence', reason: reasons.socialProof.none(unit), evidenceLines: metric ? [registerLine(metric)] : [] };

  const lines = [registerLine(metric)];
  const measured = metric.valueNum;
  const shownUnit = metric.valueUnit ?? unit;
  const asOf = metric.asOf ? fmtDate(metric.asOf) : '';
  const claimed = claim.facts.value;

  // 2. claimed more than measured (takes priority over staleness)
  if (claimed !== undefined && claimed > measured) {
    let rewrite: string | undefined;
    if (claim.facts.unitFamily === 'rating') {
      if (metric.asOf) rewrite = rewrites.rating(fmtNum(measured), metric.title, fmtMonthYear(metric.asOf));
    } else if (claim.facts.numberToken) {
      const nf = niceFloor(measured);
      const keepPlus = claim.facts.plus && nf >= 10;
      rewrite = replaceNumberToken(claim.claimText, claim.facts.numberToken, `${fmtNum(nf)}${keepPlus ? '+' : ''}`) ?? undefined;
    }
    return { verdict: 'contradicted', reason: reasons.socialProof.higher(fmtNum(measured), shownUnit, asOf), evidenceLines: lines, rewrite };
  }
  // 3. too old
  if (metric.asOf) {
    const days = diffDays(metric.asOf, ctx.today);
    if (days > ctx.policy.metricMaxAgeDays) return { verdict: 'stale', reason: reasons.socialProof.old(days, ctx.policy.metricMaxAgeDays), evidenceLines: lines };
  }
  // 4. supported
  return { verdict: 'supported', reason: reasons.socialProof.supported(fmtNum(measured), shownUnit, asOf), evidenceLines: lines };
}
