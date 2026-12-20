import { Queue } from '@forge/events';
import { listTripwireClaimIds } from '../data/claims';
import { describeError } from '../shared/errors';
import { refsForEvent, sweepJobs } from '../shared/tripwire';
import type { JiraEvent, TripwireJob } from '../shared/tripwire';
import { enqueueTripwires } from './queue';
import { runTripwire } from './tripwire';
import { tripwireDeps } from './wiring';

// Product events, the scheduled jobs and the `reverify` consumer (brief 7.3 flows 2, 3 and 6). Logs: ids and counts only.

/** Jira: an issue or a release version changed. Only queues the work, so the trigger stays fast. */
export async function onIssueUpdated(event: JiraEvent): Promise<void> {
  const refs = refsForEvent(event);
  console.log('jira event', event.eventType ?? '', refs.map((r) => `${r.kind}:${r.id}`).join(' ') || 'ignored');
  if (refs.length) await enqueueTripwires([{ kind: 'refs', refs, trigger: 'jira' }]);
}

/**
 * Confluence: a page was edited. Nothing to write: "page changed" comes from comparing the page's version with the
 * checked one (byline and panel), and there is no automatic LLM call.
 */
export async function onPageUpdated(): Promise<void> {}

export async function reverifyWorker(event: { body?: { job?: TripwireJob } }): Promise<void> {
  const job = event.body?.job;
  if (!job) return;
  const r = await runTripwire(tripwireDeps(), job, new Date().toISOString()); // the clock lives here, never in the engine
  console.log('tripwire', job.kind, `claims=${r.claims} changed=${r.changed} comments=${r.comments}`);
}

/** Migrations run on install and upgrade, and hourly as a fallback (brief section 8). */
const pushMigrate = async (): Promise<void> => {
  await new Queue({ key: 'migrate' }).push({ body: { reason: 'lifecycle' } });
};
export const onLifecycle = pushMigrate;

export const hourly = pushMigrate;

/** Every five minutes: re-verify every claim that has evidence bound to it (no LLM). Stops early when there is none. */
export async function tripwireSweep(): Promise<void> {
  try {
    const ids = await listTripwireClaimIds();
    if (!ids.length) return;
    console.log('tripwire sweep claims', ids.length);
    await enqueueTripwires(sweepJobs(ids, 'scheduled'));
  } catch (e) {
    // Before the first migration has run there are no tables yet; the next run tries again.
    console.error('tripwire sweep failed', describeError(e));
  }
}
