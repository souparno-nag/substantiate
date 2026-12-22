import { randomUUID } from 'crypto';
import type { ClaimType, EvidenceKind, RegisterEntry } from '../engine/types';
import { evidenceFromRow } from './mappers';
import { placeholders } from './guard';
import { exec, query } from './sql';

// Evidence register (brief section 8, table `evidence`). Parameterised, one statement per call.

export interface NewEvidence {
  kind: EvidenceKind;
  claimType: ClaimType;
  title: string;
  subject?: string | null;
  standard?: string | null;
  valueNum?: number | null;
  valueUnit?: string | null;
  valueText?: string | null;
  versionTested?: string | null;
  asOf?: string | null; // YYYY-MM-DD
  validUntil?: string | null;
  flags?: string[];
  sourceUrl?: string | null;
  confluencePageId?: string | null;
  ownerAccountId?: string | null;
}

const stamp = (iso: string) => iso.replace('T', ' ').slice(0, 19);

export async function insertEvidence(e: NewEvidence, nowIso: string): Promise<string> {
  const id = randomUUID();
  await exec(
    `INSERT INTO evidence (id, kind, claim_type, title, subject, standard, value_num, value_unit, value_text, version_tested, as_of, valid_until, flags, source_url, confluence_page_id, owner_account_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, e.kind, e.claimType, e.title, e.subject ?? null, e.standard ?? null, e.valueNum ?? null, e.valueUnit ?? null, e.valueText ?? null,
      e.versionTested ?? null, e.asOf ?? null, e.validUntil ?? null, (e.flags ?? []).join(',') || null, e.sourceUrl ?? null, e.confluencePageId ?? null,
      e.ownerAccountId ?? null, stamp(nowIso), stamp(nowIso),
    ],
  );
  return id;
}

export async function findEvidenceIdByTitle(title: string): Promise<string | null> {
  const rows = await query<{ id: string }>('SELECT id FROM evidence WHERE title = ? LIMIT 1', [title]);
  return rows.length ? rows[0].id : null;
}

export async function evidenceTableExists(): Promise<boolean> {
  try {
    await query('SELECT id FROM evidence LIMIT 1', []);
    return true;
  } catch {
    return false;
  }
}

export async function deleteEvidenceById(id: string): Promise<boolean> {
  return (await exec('DELETE FROM evidence WHERE id = ?', [id])) !== 0;
}

export type StoredEvidenceEntry = RegisterEntry & { confluencePageId: string | null };

/**
 * DATE columns come back as calendar dates in text. Left to the driver they arrive as a time, which a time zone moved
 * to the day before on the site (10 Dec showed as 9 Dec).
 */
export const EVIDENCE_COLUMNS = "*, DATE_FORMAT(as_of, '%Y-%m-%d') AS as_of_day, DATE_FORMAT(valid_until, '%Y-%m-%d') AS valid_until_day";

export async function listEvidence(): Promise<StoredEvidenceEntry[]> {
  return (await query<Record<string, unknown>>(`SELECT ${EVIDENCE_COLUMNS} FROM evidence ORDER BY updated_at DESC LIMIT 500`, [])).map(evidenceFromRow);
}

export async function getEvidenceByIds(ids: string[]): Promise<StoredEvidenceEntry[]> {
  if (!ids.length) return [];
  return (await query<Record<string, unknown>>(`SELECT ${EVIDENCE_COLUMNS} FROM evidence WHERE id IN (${placeholders(ids.length)})`, ids)).map(evidenceFromRow);
}

export async function getEvidence(id: string): Promise<StoredEvidenceEntry | null> {
  return (await getEvidenceByIds([id]))[0] ?? null;
}

export async function updateEvidence(id: string, e: NewEvidence, nowIso: string): Promise<boolean> {
  const n = await exec(
    `UPDATE evidence SET kind = ?, claim_type = ?, title = ?, subject = ?, standard = ?, value_num = ?, value_unit = ?, value_text = ?, version_tested = ?,
         as_of = ?, valid_until = ?, flags = ?, source_url = ?, confluence_page_id = ?, updated_at = ? WHERE id = ?`,
    [
      e.kind, e.claimType, e.title, e.subject ?? null, e.standard ?? null, e.valueNum ?? null, e.valueUnit ?? null, e.valueText ?? null, e.versionTested ?? null,
      e.asOf ?? null, e.validUntil ?? null, (e.flags ?? []).join(',') || null, e.sourceUrl ?? null, e.confluencePageId ?? null, stamp(nowIso), id,
    ],
  );
  return n !== 0;
}
