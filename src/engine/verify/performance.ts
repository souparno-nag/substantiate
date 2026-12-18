import { reasons, rewrites } from '../../copy/strings';
import { fmtMonShortYear, fmtMonthYear, monthsBetween } from '../dates';
import { decapitalise, fmtNum } from '../rewrite';
import { majorOf } from '../versions';
import type { Bundle, Claim, Ctx, RegisterEntry, VerifyResult } from '../types';
import { currentVersionFor, itemLine, latestByAsOf, registerLine, unitSymbol } from './common';

/** Claimed and measured quantities as multiples ("x"), converting percentages (50% faster = 1.5x). */
function asMultiple(value: number, unit: string | null): number {
  return unit === '%' ? 1 + value / 100 : value;
}
const isPercent = (u: string | null | undefined) => u === '%';

// 9.4 Performance.
export function verifyPerformance(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const subject = claim.subject ?? bundle.register[0]?.subject ?? 'this feature';
  const bench: RegisterEntry | null = latestByAsOf(bundle.register.filter((e) => e.kind === 'benchmark'));
  // 1. no benchmark
  if (!bench) return { verdict: 'no_evidence', reason: reasons.performance.none(subject), evidenceLines: bundle.jiraItems.map((i) => itemLine(i, ctx)) };

  const lines = [registerLine(bench), ...bundle.jiraItems.map((i) => itemLine(i, ctx))];
  // 2. superlative
  if (claim.facts.superlative) return { verdict: 'needs_qualifier', reason: reasons.performance.superlative(), evidenceLines: lines };

  const measured = bench.valueNum;
  const measuredUnit = bench.valueUnit && /^(x|×|times)$/i.test(bench.valueUnit) ? 'x' : bench.valueUnit;
  const notes: string[] = [];
  let contradicted: string | null = null;

  // 3. claimed value above the measured value (takes priority)
  if (claim.facts.value !== undefined && measured !== null) {
    const claimedUnit = claim.facts.unit ?? null;
    const comparable = isPercent(claimedUnit) !== isPercent(measuredUnit) ? asMultiple(claim.facts.value, claimedUnit) > asMultiple(measured, measuredUnit ?? null) : claim.facts.value > measured;
    if (comparable) {
      contradicted = reasons.performance.higher(`${fmtNum(measured)}${unitSymbol(measuredUnit === 'x' ? 'x' : measuredUnit)}`, `${fmtNum(claim.facts.value)}${unitSymbol(claimedUnit)}`);
    }
  }
  // 4. benchmark too old (whole months from as_of; an undated benchmark can't be aged, the register form requires as-of)
  if (bench.asOf) {
    const months = monthsBetween(bench.asOf, ctx.today);
    if (months > ctx.policy.benchmarkMaxAgeMonths) notes.push(reasons.performance.old(months, ctx.policy.benchmarkMaxAgeMonths));
  }
  // 5. tested on an older major version than the current release
  const current = currentVersionFor(bundle, ctx);
  const testedMajor = bench.versionTested ? majorOf(bench.versionTested) : null;
  const currentMajor = current ? majorOf(current.number) : null;
  if (bench.versionTested && current && testedMajor !== null && currentMajor !== null && testedMajor < currentMajor) {
    notes.push(reasons.performance.oldVersion(bench.versionTested, current.name));
  }

  const rewriteFor = (): string | undefined => {
    if (measured === null || !bench.asOf || !bench.versionTested) return undefined;
    const baseline = bench.valueText && /^than\s/i.test(bench.valueText.trim()) ? bench.valueText.trim() : '';
    return rewrites.benchmark(fmtMonthYear(bench.asOf), bench.versionTested, decapitalise(subject), `${fmtNum(measured)}${unitSymbol(measuredUnit === 'x' ? 'x' : measuredUnit)}`, baseline);
  };

  if (contradicted) {
    return { verdict: 'contradicted', reason: [contradicted, ...notes].join(' '), evidenceLines: lines, rewrite: rewriteFor() };
  }
  if (notes.length) return { verdict: 'stale', reason: notes.join(' '), evidenceLines: lines, rewrite: rewriteFor() };
  // 6. establishment claim without a method link
  if (claim.facts.establishment && !bench.sourceUrl) return { verdict: 'needs_qualifier', reason: reasons.performance.needsMethod(), evidenceLines: lines };
  // 7. supported
  return {
    verdict: 'supported',
    reason: reasons.performance.supported(
      bench.versionTested ?? '?',
      bench.asOf ? fmtMonShortYear(bench.asOf) : '?',
      `${measured === null ? '' : fmtNum(measured)}${unitSymbol(measuredUnit === 'x' ? 'x' : measuredUnit)}`,
    ),
    evidenceLines: lines,
  };
}
