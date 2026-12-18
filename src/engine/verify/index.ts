import { evidenceCopy, reasons } from '../../copy/strings';
import { fmtDate } from '../dates';
import type { Bundle, Claim, ClaimType, Ctx, VerifyResult } from '../types';
import { verifyAvailability } from './availability';
import { emptyBundle } from './common';
import { verifyEnvironmental } from './environmental';
import { verifyPerformance } from './performance';
import { verifySecurity } from './security';
import { verifySocialProof } from './socialProof';
import { verifyTiming } from './timing';

// 10.4 verify(claim, bundle, ctx). One pure function per type implementing 9.4. This directory is
// the only place verdicts are produced; LLM output is never a verdict.
export const VERIFIERS: Record<ClaimType, (c: Claim, b: Bundle, x: Ctx) => VerifyResult> = {
  availability: verifyAvailability,
  timing: verifyTiming,
  performance: verifyPerformance,
  security: verifySecurity,
  social_proof: verifySocialProof,
  environmental: verifyEnvironmental,
};

export function verify(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const r = VERIFIERS[claim.type](claim, bundle, ctx);
  // Unknown is not fine (6.5): an empty bundle can never be Supported.
  if (r.verdict === 'supported' && emptyBundle(bundle)) {
    return { verdict: 'no_evidence', reason: reasons.availability.none(claim.subject ?? 'this claim'), evidenceLines: [] };
  }
  if (bundle.library) {
    const l = bundle.library;
    r.evidenceLines.push({
      source: 'library',
      label: 'Claims library',
      value: l.approvedBy && l.approvedAt ? evidenceCopy.library(l.approvedBy, fmtDate(l.approvedAt)) : evidenceCopy.libraryNoWho(),
      asOf: l.approvedAt,
      url: null,
    });
  }
  return r;
}
