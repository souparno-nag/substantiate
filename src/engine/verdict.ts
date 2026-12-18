import { groupLabels, verdictLabels, verdictMeanings } from '../copy/strings';
import type { Verdict } from './types';

export type VerdictGroup = 'ok' | 'attention' | 'not_supported';
export interface VerdictMeta {
  verdict: Verdict;
  label: string;
  meaning: string;
  group: VerdictGroup;
  lozenge: 'success' | 'moved' | 'removed';
  icon: 'check' | 'warning' | 'clock' | 'cross' | 'question' | 'block';
}

const STRUCT: Record<Verdict, Pick<VerdictMeta, 'group' | 'lozenge' | 'icon'>> = {
  supported: { group: 'ok', lozenge: 'success', icon: 'check' },
  needs_qualifier: { group: 'attention', lozenge: 'moved', icon: 'warning' },
  stale: { group: 'attention', lozenge: 'moved', icon: 'clock' },
  contradicted: { group: 'not_supported', lozenge: 'removed', icon: 'cross' },
  no_evidence: { group: 'not_supported', lozenge: 'removed', icon: 'question' },
  restricted: { group: 'not_supported', lozenge: 'removed', icon: 'block' },
};

export function verdictMeta(v: Verdict): VerdictMeta {
  return { verdict: v, label: verdictLabels[v], meaning: verdictMeanings[v], ...STRUCT[v] };
}
export function groupOf(v: Verdict): VerdictGroup {
  return STRUCT[v].group;
}
export function groupLabel(g: VerdictGroup): string {
  return groupLabels[g];
}
export function summarise(verdicts: Verdict[]): Record<VerdictGroup, number> {
  const out: Record<VerdictGroup, number> = { ok: 0, attention: 0, not_supported: 0 };
  for (const v of verdicts) out[groupOf(v)] += 1;
  return out;
}
