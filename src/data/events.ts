import { randomUUID } from 'crypto';
import type { CheckDoneDetail } from '../shared/records';
import { fromDb, toDb } from '../shared/time';
import { limitTo } from './guard';
import { query, exec } from './sql';

export type EventKind = 'check_done' | 'verdict_changed' | 'evidence_changed' | 'sent_to_legal' | 'approved' | 'rejected' | 'retired' | 'rewrite_applied' | 'comment_posted' | 'settings_changed';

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

const toEvent = (r: Record<string, unknown>): EventRecord => ({
  id: String(r.id),
  at: fromDb(r.at as string) ?? new Date(0).toISOString(),
  kind: String(r.kind) as EventKind,
  claimId: r.claim_id ? String(r.claim_id) : null,
  contentId: r.content_id ? String(r.content_id) : null,
  detail: parse(r.detail_json),
  actor: r.actor ? String(r.actor) : null,
});

export async function listEvents(limit: number): Promise<EventRecord[]> {
  return (await query<Record<string, unknown>>(`SELECT * FROM events ORDER BY at DESC ${limitTo(limit)}`)).map(toEvent);
}

/** A page's verdict changes and comments since `sinceIso`: what the footer comment rate limit and batching read. */
export async function listNoticeEvents(contentId: string, sinceIso: string): Promise<EventRecord[]> {
  return (
    await query<Record<string, unknown>>(
      `SELECT * FROM events WHERE at >= ? AND content_id = ? AND kind IN ('verdict_changed', 'comment_posted') ORDER BY at DESC ${limitTo(500)}`,
      [toDb(sinceIso), contentId],
    )
  ).map(toEvent);
}

/** Pages with a verdict change since `sinceIso`: the candidates for a held-back footer comment. */
export async function pagesWithChanges(sinceIso: string): Promise<string[]> {
  const rows = await query<{ content_id: string }>(
    `SELECT DISTINCT content_id FROM events WHERE at >= ? AND kind = 'verdict_changed' AND content_id IS NOT NULL ${limitTo(500)}`,
    [toDb(sinceIso)],
  );
  return rows.map((r) => String(r.content_id));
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

export interface KindCount {
  kind: string;
  total: number;
  /** Events that belong to no page (register edits, settings changes). */
  siteWide: number;
}
/** Counts only, for the logs: whether events are being stored, without reading what they say. */
export async function countEventsByKind(): Promise<KindCount[]> {
  const rows = await query<{ kind: string; total: number | string; site_wide: number | string }>(
    'SELECT kind, COUNT(*) AS total, SUM(CASE WHEN content_id IS NULL THEN 1 ELSE 0 END) AS site_wide FROM events GROUP BY kind',
    [],
  );
  return rows.map((r) => ({ kind: r.kind, total: Number(r.total), siteWide: Number(r.site_wide) }));
}

/** A claim's legal decisions, newest first: what Restore returns a dismissed claim to. */
export async function listDecisions(claimId: string): Promise<EventRecord[]> {
  return (
    await query<Record<string, unknown>>(`SELECT * FROM events WHERE claim_id = ? AND kind IN ('approved', 'rejected') ORDER BY at DESC ${limitTo(10)}`, [claimId])
  ).map(toEvent);
}
