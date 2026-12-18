import { reasons, rewrites } from '../../copy/strings';
import { fmtDate, fmtMonthYear } from '../dates';
import { pickBoundVersion } from '../versions';
import type { Bundle, Claim, Ctx, VerifyResult } from '../types';
import { itemLine, versionLine } from './common';

// 9.4 Timing. Apply in order; the first match wins. D = release date of v, [S, E] = claimed period, T = today.
export function verifyTiming(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const subject = claim.subject ?? 'this feature';
  const lines = [...bundle.jiraItems.map((i) => itemLine(i, ctx)), ...bundle.versions.map((v) => versionLine(v, ctx))];
  const period = claim.facts.period;
  const T = ctx.today;

  // 1. no period resolved
  if (!period) return { verdict: 'no_evidence', reason: reasons.timing.noPeriod(), evidenceLines: lines };
  // 2. no bound version with a release date
  const v = pickBoundVersion(bundle.versions);
  if (!v || !v.releaseDate) return { verdict: 'no_evidence', reason: reasons.timing.noRelease(subject), evidenceLines: lines };
  const D = v.releaseDate;
  // 3. already released
  if (v.released) {
    return { verdict: 'stale', reason: reasons.timing.alreadyReleased(fmtDate(D)), evidenceLines: lines, rewrite: rewrites.availableNow(subject) };
  }
  // 4. the period has ended without a release
  if (period.end < T) return { verdict: 'contradicted', reason: reasons.timing.periodPassed(period.label), evidenceLines: lines };
  // 5. planned after the period
  if (D > period.end) {
    return {
      verdict: 'contradicted',
      reason: reasons.timing.afterPeriod(v.name, fmtDate(D), period.label),
      evidenceLines: lines,
      rewrite: rewrites.comingIn(subject, fmtMonthYear(D)),
    };
  }
  // 6. overdue
  if (D < T) return { verdict: 'stale', reason: reasons.timing.overdue(v.name, fmtDate(D)), evidenceLines: lines };
  // 7. T <= D <= E (shipping before the period starts also counts)
  return { verdict: 'supported', reason: reasons.timing.within(v.name, fmtDate(D), period.label), evidenceLines: lines };
}
