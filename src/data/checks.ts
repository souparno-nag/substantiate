import type { CheckRecord } from '../shared/records';
import { fromDb, toDb } from '../shared/time';
import { checkFromRow } from './mappers';
import { placeholders } from './guard';
import { exec, query } from './sql';

export async function insertCheck(c: Pick<CheckRecord, 'id' | 'contentId' | 'contentKind' | 'contentVersion' | 'flatJson' | 'requestedBy' | 'ownerIds' | 'startedAt'>): Promise<void> {
  await exec(
    `INSERT INTO checks (id, content_id, content_kind, content_version, flat_json, status, requested_by, owner_ids, started_at)
     VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?)`,
    [c.id, c.contentId, c.contentKind, c.contentVersion, c.flatJson, c.requestedBy, c.ownerIds, toDb(c.startedAt)],
  );
}

export async function getCheck(id: string): Promise<CheckRecord | null> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM checks WHERE id = ?', [id]);
  return rows.length ? checkFromRow(rows[0]) : null;
}

export async function latestCheck(contentId: string): Promise<CheckRecord | null> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM checks WHERE content_id = ? ORDER BY started_at DESC LIMIT 1', [contentId]);
  return rows.length ? checkFromRow(rows[0]) : null;
}

export async function latestDoneCheck(contentId: string): Promise<CheckRecord | null> {
  const rows = await query<Record<string, unknown>>("SELECT * FROM checks WHERE content_id = ? AND status = 'done' ORDER BY started_at DESC LIMIT 1", [contentId]);
  return rows.length ? checkFromRow(rows[0]) : null;
}

export async function markRunning(id: string): Promise<void> {
  await exec("UPDATE checks SET status = 'running' WHERE id = ?", [id]);
}

export interface FinishInfo {
  status: 'done' | 'failed';
  mode: 'ai' | 'basic' | null;
  error: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  finishedAt: string;
}
/** Saves the outcome and drops the flattened page text (brief 8: deleted when the check finishes). */
export async function finishCheck(id: string, f: FinishInfo): Promise<void> {
  await exec(
    'UPDATE checks SET status = ?, mode = ?, error = ?, model = ?, tokens_in = ?, tokens_out = ?, finished_at = ?, flat_json = NULL WHERE id = ?',
    [f.status, f.mode, f.error, f.model, f.tokensIn, f.tokensOut, toDb(f.finishedAt), id],
  );
}

export async function setCheckVersion(id: string, version: number): Promise<void> {
  await exec('UPDATE checks SET content_version = ? WHERE id = ?', [version, id]);
}

/** AI checks started since `sinceIso` (the daily cap, brief 8 and 10.7). */
export async function countAiChecksSince(sinceIso: string): Promise<number> {
  const rows = await query<{ n: number | string }>("SELECT COUNT(*) AS n FROM checks WHERE mode = 'ai' AND started_at >= ?", [toDb(sinceIso)]);
  return Number(rows[0]?.n ?? 0);
}

/** When these checks finished: what At risk shows for a verdict that never changed. */
export async function getCheckTimes(ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  const rows = await query<{ id: string; finished_at: string | null }>(`SELECT id, finished_at FROM checks WHERE id IN (${placeholders(ids.length)})`, ids);
  for (const r of rows) out.set(r.id, fromDb(r.finished_at));
  return out;
}

/** The stored owner ids for these checks (the ledger's Owner column). */
export async function getCheckOwners(ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  const rows = await query<{ id: string; owner_ids: string | null }>(`SELECT id, owner_ids FROM checks WHERE id IN (${placeholders(ids.length)})`, ids);
  for (const r of rows) out.set(r.id, r.owner_ids);
  return out;
}
