import { runMigrations } from '../data/db';

export async function migrateWorker(): Promise<void> {
  const applied = await runMigrations();
  console.log(`migrations applied: ${applied.length}`); // ids and counts only
}
