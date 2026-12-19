import { randomUUID } from 'crypto';
import type { CheckDoneDetail } from '../shared/records';
import { fromDb, toDb } from '../shared/time';
import { limitTo } from './guard';
import { query, exec } from './sql';

export type EventKind = 'check_done' | 'verdict_changed' | 'evidence_changed' | 'sent_to_legal' | 'approved' | 'rejected' | 'rewrite_applied' | 'comment_posted' | 'settings_changed';

export interface EventRecord {
  id: string;
  at: string;
  kind: EventKind;
  claimId: string | null;
  contentId: string | null;
  detail: Record<string, unknown> | null;
  actor: string | null;
}

export async function insertEvent(e: { at: string; kind: EventKind; claimId?: string | null; contentId?: string | null; detail?: Record<string, unknown> | null; actor?: string | null }): Promise<void> {
  await exec('INSERT INTO events (id, at, kind, claim_id, content_id, detail_json, actor) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    randomUUID(), toDb(e.at), e.kind, e.claimId ?? null, e.contentId ?? null, e.detail ? JSON.stringify(e.detail) : null, e.actor ?? null,
  ]);
}

function parse(json: unknown): Record<string, unknown> | null {
  if (typeof json !== 'string') return null;
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function listEvents(limit: number): Promise<EventRecord[]> {
  const rows = await query<Record<string, unknown>>(`SELECT * FROM events ORDER BY at DESC ${limitTo(limit)}`);
  return rows.map((r) => ({
    id: String(r.id),
    at: fromDb(r.at as string) ?? new Date(0).toISOString(),
    kind: String(r.kind) as EventKind,
    claimId: r.claim_id ? String(r.claim_id) : null,
    contentId: r.content_id ? String(r.content_id) : null,
    detail: parse(r.detail_json),
    actor: r.actor ? String(r.actor) : null,
  }));
}

/** The details of a finished check (truncation, why basic mode, cap), kept on its check_done event. */
export async function checkDoneDetail(contentId: string, checkId: string): Promise<CheckDoneDetail | null> {
  const rows = await query<{ detail_json: string | null }>("SELECT detail_json FROM events WHERE kind = 'check_done' AND content_id = ? ORDER BY at DESC LIMIT 5", [contentId]);
  for (const r of rows) {
    const d = parse(r.detail_json) as CheckDoneDetail | null;
    if (d && d.checkId === checkId) return d;
  }
  return null;
}
