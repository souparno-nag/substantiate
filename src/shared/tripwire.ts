import type { RefKind } from '../engine/types';
import { legalCopy } from '../copy/strings';

// Tripwires (brief 7.3 flows 2 and 3, 10.5): what a Jira event means, and the jobs on the `reverify` queue. Pure.

export type TripwireTrigger = 'jira' | 'scheduled' | 'manual';
export const TRIPWIRE_TRIGGERS: readonly TripwireTrigger[] = ['jira', 'scheduled', 'manual'];

export interface Ref {
  kind: Extract<RefKind, 'jira_issue' | 'jira_version'>;
  id: string;
}

export type TripwireJob =
  | { kind: 'refs'; refs: Ref[]; trigger: 'jira' }
  | { kind: 'claims'; claimIds: string[]; trigger: 'scheduled' | 'manual'; actor?: string | null }
  /** Post footer comments held back by the rate limit. */
  | { kind: 'notices' };

/** One job at a time, so two re-checks of the same page can't both post a footer comment. */
export const TRIPWIRE_CONCURRENCY = { key: 'substantiate-reverify', limit: 1 };
export const BATCH_SIZE = 300;

export interface JiraEvent {
  eventType?: string;
  selfGenerated?: boolean;
  issue?: { id?: string; fields?: { labels?: unknown } };
  changelog?: { items?: Array<{ field?: string; fieldId?: string; from?: string | null; to?: string | null }> };
  version?: { id?: string };
}

/** Status, resolution, fix versions or due date (brief 7.3). Jira names a field by `fieldId`, and by `field` for display. */
const FIELDS = new Set(['status', 'resolution', 'fixversions', 'fix version', 'duedate', 'due date']);
const FIX_VERSION = new Set(['fixversions', 'fix version']);
/** A release, its reversal, or an edit (the payload has no old values, so a date change can't be told from a rename). */
const VERSION_EVENTS = new Set(['avi:jira:released:version', 'avi:jira:unreleased:version', 'avi:jira:updated:version']);

/** The evidence a Jira event touches, or nothing when no claim can be affected. */
export function refsForEvent(e: JiraEvent): Ref[] {
  if (e.selfGenerated) return [];
  if (e.eventType && VERSION_EVENTS.has(e.eventType)) return e.version?.id ? [{ kind: 'jira_version', id: String(e.version.id) }] : [];
  if (!e.issue?.id) return [];
  const labels = e.issue.fields?.labels;
  if (Array.isArray(labels) && labels.includes(legalCopy.label)) return [];

  const names = (i: { field?: string; fieldId?: string }) => [i.fieldId, i.field].map((n) => (n ?? '').toLowerCase());
  const relevant = (e.changelog?.items ?? []).filter((i) => names(i).some((n) => FIELDS.has(n)));
  if (!relevant.length) return [];
  const versions = new Set<string>();
  for (const i of relevant) {
    if (!names(i).some((n) => FIX_VERSION.has(n))) continue;
    for (const id of [i.from, i.to]) if (id) versions.add(String(id));
  }
  return [{ kind: 'jira_issue', id: String(e.issue.id) }, ...Array.from(versions, (id): Ref => ({ kind: 'jira_version', id }))];
}

/** The jobs for a sweep: claims in batches, then one job for comments that are due. */
export function sweepJobs(claimIds: string[], trigger: 'scheduled' | 'manual', actor: string | null = null): TripwireJob[] {
  const jobs: TripwireJob[] = [];
  for (let i = 0; i < claimIds.length; i += BATCH_SIZE) jobs.push({ kind: 'claims', claimIds: claimIds.slice(i, i + BATCH_SIZE), trigger, actor });
  jobs.push({ kind: 'notices' });
  return jobs;
}
