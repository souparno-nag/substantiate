import { randomUUID } from 'crypto';
import { sql } from '@forge/sql';
import type { ClaimType, EvidenceKind } from '../engine/types';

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
  await sql
    .prepare(
      `INSERT INTO evidence (id, kind, claim_type, title, subject, standard, value_num, value_unit, value_text, version_tested, as_of, valid_until, flags, source_url, confluence_page_id, owner_account_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bindParams(
      id, e.kind, e.claimType, e.title, e.subject ?? null, e.standard ?? null, e.valueNum ?? null, e.valueUnit ?? null, e.valueText ?? null,
      e.versionTested ?? null, e.asOf ?? null, e.validUntil ?? null, (e.flags ?? []).join(',') || null, e.sourceUrl ?? null, e.confluencePageId ?? null,
      e.ownerAccountId ?? null, stamp(nowIso), stamp(nowIso),
    )
    .execute();
  return id;
}

export async function findEvidenceIdByTitle(title: string): Promise<string | null> {
  const res = await sql.prepare('SELECT id FROM evidence WHERE title = ? LIMIT 1').bindParams(title).execute();
  const rows = res.rows as Array<{ id: string }>;
  return rows.length ? rows[0].id : null;
}

export async function evidenceTableExists(): Promise<boolean> {
  try {
    await sql.prepare('SELECT id FROM evidence LIMIT 1').execute();
    return true;
  } catch {
    return false;
  }
}

export async function deleteEvidenceById(id: string): Promise<boolean> {
  const res = await sql.prepare('DELETE FROM evidence WHERE id = ?').bindParams(id).execute();
  return (res.rows as { affectedRows?: number }).affectedRows !== 0;
}
