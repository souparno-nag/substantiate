import { sql, migrationRunner } from '@forge/sql';
import { MIGRATIONS } from './migrations';

/** Runs all pending migrations. Idempotent (migrationRunner skips applied names). */
export async function runMigrations(): Promise<string[]> {
  let runner = migrationRunner;
  for (const m of MIGRATIONS) runner = runner.enqueue(m.name, m.statement);
  return runner.run();
}

export async function listMigrations(): Promise<Array<{ name: string; migratedAt: string }>> {
  const rows = await migrationRunner.list();
  return rows.map((r) => ({ name: r.name, migratedAt: new Date(r.migratedAt).toISOString() }));
}

export async function upsertSetting(k: string, v: string): Promise<void> {
  await sql
    .prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)')
    .bindParams(k, v)
    .execute();
}

export async function getSetting(k: string): Promise<string | null> {
  const res = await sql.prepare('SELECT v FROM settings WHERE k = ?').bindParams(k).execute();
  const rows = res.rows as Array<{ v: string }>;
  return rows.length ? rows[0].v : null;
}

export async function deleteSetting(k: string): Promise<void> {
  await sql.prepare('DELETE FROM settings WHERE k = ?').bindParams(k).execute();
}
