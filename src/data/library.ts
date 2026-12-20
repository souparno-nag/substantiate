import type { LibraryEntry } from '../engine/types';
import { libraryFromRow } from './mappers';
import { placeholders } from './guard';
import { exec, query } from './sql';
import { toDb } from '../shared/time';

export async function listApproved(): Promise<LibraryEntry[]> {
  return (await query<Record<string, unknown>>("SELECT * FROM library WHERE status = 'approved'", [])).map(libraryFromRow);
}
export async function listLibrary(): Promise<LibraryEntry[]> {
  return (await query<Record<string, unknown>>('SELECT * FROM library ORDER BY approved_at DESC LIMIT 200', [])).map(libraryFromRow);
}

export async function getLibraryByIds(ids: string[]): Promise<LibraryEntry[]> {
  if (!ids.length) return [];
  return (await query<Record<string, unknown>>(`SELECT * FROM library WHERE id IN (${placeholders(ids.length)})`, ids)).map(libraryFromRow);
}

export interface NewApproval {
  id: string;
  canonicalText: string;
  claimType: LibraryEntry['claimType'];
  subject: string | null;
  bindings: LibraryEntry['bindings'];
  approvedBy: string | null;
  approvedAt: string;
  legalIssueKey: string;
  notes: string | null;
}
export async function insertApproval(a: NewApproval): Promise<void> {
  await exec(
    `INSERT INTO library (id, canonical_text, claim_type, subject, bindings_json, status, approved_by, approved_at, legal_issue_key, notes)
     VALUES (?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?)`,
    [
      a.id, a.canonicalText, a.claimType, a.subject, JSON.stringify(a.bindings.map((b) => ({ ref_kind: b.refKind, ref_id: b.refId }))),
      a.approvedBy, toDb(a.approvedAt), a.legalIssueKey, a.notes,
    ],
  );
}

/** Retires approved wording. False when it was not approved (any more). */
export async function retireApproval(id: string): Promise<boolean> {
  return (await exec("UPDATE library SET status = 'retired' WHERE id = ? AND status = 'approved'", [id])) !== 0;
}

export async function getLibraryByLegalKeys(keys: string[]): Promise<LibraryEntry[]> {
  if (!keys.length) return [];
  return (await query<Record<string, unknown>>(`SELECT * FROM library WHERE status = 'approved' AND legal_issue_key IN (${placeholders(keys.length)})`, keys)).map(libraryFromRow);
}
