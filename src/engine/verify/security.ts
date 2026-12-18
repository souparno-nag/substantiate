import { reasons, rewrites } from '../../copy/strings';
import { diffDays, fmtDate } from '../dates';
import type { Bundle, Claim, Ctx, RegisterEntry, VerifyResult } from '../types';
import { registerLine } from './common';

// 9.4 Security and compliance.
export function verifySecurity(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const standard = claim.facts.standard ?? 'security';
  const certs = bundle.register.filter((e) => e.kind === 'certificate');
  // 1. nothing on file
  if (!certs.length) return { verdict: 'no_evidence', reason: reasons.security.none(standard), evidenceLines: [] };

  const cert: RegisterEntry = [...certs].sort((a, b) => (b.validUntil ?? '').localeCompare(a.validUntil ?? ''))[0];
  const lines = [registerLine(cert)];
  // 2. expired
  if (cert.validUntil && cert.validUntil < ctx.today) {
    return { verdict: 'stale', reason: reasons.security.expired(cert.title, fmtDate(cert.validUntil)), evidenceLines: lines };
  }
  // 3. SOC 2 is an attestation, not a certification
  if (claim.facts.standard === 'SOC 2' && claim.facts.certified) {
    const type = /\bType\s+(II|I)\b/i.exec(cert.title)?.[0].replace(/^type/i, 'Type') ?? '';
    return {
      verdict: 'needs_qualifier',
      reason: cert.validUntil ? reasons.security.attestation(cert.title, fmtDate(cert.validUntil)) : reasons.security.attestationNoDate(cert.title),
      evidenceLines: lines,
      rewrite: rewrites.soc2Report(ctx.company, type),
    };
  }
  // 4. supported, with an expiry warning inside cert_warning_days
  let reason = cert.validUntil ? reasons.security.valid(cert.title, fmtDate(cert.validUntil)) : reasons.security.validNoDate(cert.title);
  if (cert.validUntil) {
    const days = diffDays(ctx.today, cert.validUntil);
    if (days <= ctx.policy.certWarningDays) reason += ` ${reasons.security.expiresIn(days)}`;
  }
  return { verdict: 'supported', reason, evidenceLines: lines };
}
