import { evidenceCopy } from '../../copy/strings';
import { fmtDate } from '../dates';
import { fmtNum } from '../rewrite';
import { compareNumbers, parseVersionNumber } from '../versions';
import type { Bundle, Ctx, CurrentVersion, EvidenceLine, JiraItem, JiraVersion, RegisterEntry } from '../types';

export function versionLine(v: JiraVersion, ctx: Ctx): EvidenceLine {
  const value = v.released
    ? v.releaseDate
      ? evidenceCopy.jiraVersionReleased(fmtDate(v.releaseDate))
      : evidenceCopy.jiraVersionReleasedNoDate()
    : v.releaseDate
      ? evidenceCopy.jiraVersionPlanned(fmtDate(v.releaseDate))
      : evidenceCopy.jiraVersionUndated();
  return { source: 'jira', label: v.name, value, asOf: ctx.today, url: null };
}
export function itemLine(i: JiraItem, ctx: Ctx): EvidenceLine {
  return { source: 'jira', label: `${i.key} ${i.summary}`, value: evidenceCopy.jiraItem(i.statusName), asOf: ctx.today, url: i.url ?? null };
}
export function registerLine(e: RegisterEntry): EvidenceLine {
  let value: string;
  switch (e.kind) {
    case 'certificate':
      value = e.validUntil ? evidenceCopy.registerCertificate(fmtDate(e.validUntil)) : evidenceCopy.registerCertificateNoDate();
      break;
    case 'metric':
      value = evidenceCopy.registerMetric(e.valueNum === null ? '' : fmtNum(e.valueNum), e.valueUnit ?? '');
      break;
    case 'benchmark': {
      const m = e.valueNum === null ? '' : `${fmtNum(e.valueNum)}${unitSymbol(e.valueUnit)}`;
      value = e.versionTested ? evidenceCopy.registerBenchmark(m, e.versionTested) : evidenceCopy.registerBenchmarkNoVersion(m);
      break;
    }
    default:
      value = evidenceCopy.registerNote(e.valueText ?? '');
  }
  return { source: 'register', label: e.title, value, asOf: e.asOf ?? e.validUntil, url: e.sourceUrl };
}
export function unitSymbol(u: string | null): string {
  if (!u) return '';
  return /^(x|×|times)$/i.test(u) ? '×' : u === '%' ? '%' : ` ${u}`;
}

/** Latest by as_of (undated last). */
export function latestByAsOf(entries: RegisterEntry[]): RegisterEntry | null {
  if (!entries.length) return null;
  return [...entries].sort((a, b) => (b.asOf ?? '').localeCompare(a.asOf ?? ''))[0];
}

/** Highest current version across the projects of the bound evidence, else across all known projects. */
export function currentVersionFor(bundle: Bundle, ctx: Ctx): CurrentVersion | null {
  const projects = Array.from(new Set([...bundle.jiraItems.map((i) => i.projectKey), ...bundle.versions.map((v) => v.projectKey)]));
  const keys = projects.length ? projects : Object.keys(ctx.currentVersionByProject);
  let best: { cv: CurrentVersion; n: number[] } | null = null;
  for (const k of keys) {
    const cv = ctx.currentVersionByProject[k];
    const n = cv ? parseVersionNumber(cv.name) : null;
    if (cv && n && (!best || compareNumbers(n, best.n) > 0)) best = { cv, n };
  }
  return best ? best.cv : null;
}

export const emptyBundle = (b: Bundle): boolean => !b.jiraItems.length && !b.versions.length && !b.register.length;
