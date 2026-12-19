import { Queue } from '@forge/events';
import { TRIPWIRE_CONCURRENCY } from '../shared/tripwire';
import type { TripwireJob } from '../shared/tripwire';

/**
 * A Jira edit can arrive as two events (a fix version removed, then another added). Waiting a few seconds lets the
 * first job read the finished edit, instead of announcing the half-way state and holding the real one for six hours.
 */
export const SETTLE_SECONDS = 10;

/** Puts tripwire jobs on the `reverify` queue. Forge takes at most 50 events per push. */
export async function enqueueTripwires(jobs: TripwireJob[]): Promise<void> {
  const queue = new Queue({ key: 'reverify' });
  for (let i = 0; i < jobs.length; i += 50) {
    await queue.push(
      jobs.slice(i, i + 50).map((job) => ({ body: { job }, concurrency: TRIPWIRE_CONCURRENCY, ...(job.kind === 'refs' ? { delayInSeconds: SETTLE_SECONDS } : {}) })),
    );
  }
}
