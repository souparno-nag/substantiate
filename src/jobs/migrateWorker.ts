import { runMigrations } from '../data/db';
import { countEventsByKind } from '../data/events';
import { describeError } from '../shared/errors';

export async function migrateWorker(): Promise<void> {
  const applied = await runMigrations();
  console.log(`migrations applied: ${applied.length}`); // ids and counts only
  try {
    const counts = await countEventsByKind();
    console.log(`events stored: ${counts.map((c) => `${c.kind}=${c.total} (site-wide ${c.siteWide})`).join(', ') || 'none'}`);
  } catch (e) {
    console.error('event count failed', describeError(e));
  }
}
