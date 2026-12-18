import { reasons, rewrites } from '../../copy/strings';
import { fmtDate, fmtMonthYear } from '../dates';
import { pickBoundVersion } from '../versions';
import type { Bundle, Claim, Ctx, EvidenceLine, VerifyResult } from '../types';
import { itemLine, registerLine, versionLine } from './common';

// 9.4 Availability. First match wins, in the order of the brief.
export function verifyAvailability(claim: Claim, bundle: Bundle, ctx: Ctx): VerifyResult {
  const subject = claim.subject ?? 'this feature';
  const lines: EvidenceLine[] = [...bundle.jiraItems.map((i) => itemLine(i, ctx)), ...bundle.versions.map((v) => versionLine(v, ctx))];

  // 1. nothing bound
  if (!bundle.jiraItems.length && !bundle.versions.length) {
    return { verdict: 'no_evidence', reason: reasons.availability.none(subject), evidenceLines: [] };
  }
  const v = pickBoundVersion(bundle.versions);
  if (v) {
    if (v.released) {
      // 2. released
      const scopeNote = bundle.register.find((e) => e.kind === 'note' && e.claimType === 'availability');
      if (claim.facts.universalScope && scopeNote) {
        return {
          verdict: 'needs_qualifier',
          reason: reasons.availability.scopeLimited(scopeNote.valueText ?? scopeNote.title, scopeNote.title),
          evidenceLines: [...lines, registerLine(scopeNote)],
        };
      }
      return {
        verdict: 'supported',
        reason: v.releaseDate ? reasons.availability.shipped(v.name, fmtDate(v.releaseDate)) : reasons.availability.shippedNoDate(v.name),
        evidenceLines: lines,
      };
    }
    // 3. not released
    return {
      verdict: 'contradicted',
      reason: v.releaseDate ? reasons.availability.notReleasedPlanned(v.name, fmtDate(v.releaseDate)) : reasons.availability.notReleased(v.name),
      evidenceLines: lines,
      rewrite: v.releaseDate ? rewrites.comingIn(subject, fmtMonthYear(v.releaseDate)) : rewrites.comingSoon(subject),
    };
  }
  const item = bundle.jiraItems[0];
  // 4. no version, work item done
  if (item.statusCategory === 'done') {
    return {
      verdict: 'supported',
      reason: item.resolutionDate ? reasons.availability.doneNoVersion(item.key, fmtDate(item.resolutionDate)) : reasons.availability.doneNoVersionNoDate(item.key),
      evidenceLines: lines,
    };
  }
  // 5. no version, not done
  return { verdict: 'contradicted', reason: reasons.availability.notDone(item.key, item.statusName), evidenceLines: lines };
}
