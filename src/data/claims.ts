import type { ClaimRecord, ClaimState } from '../shared/records';
import { toDb } from '../shared/time';
import { claimFromRow } from './mappers';
import { limitTo, placeholders } from './guard';
import { exec, query } from './sql';

const COLS = `id, content_id, content_version, check_id, claim_hash, sentence, claim_text, anchor_text, match_index, match_count, claim_type, subject,
  facts_json, verdict, reason, evidence_json, rewrite, library_id, inline_comment_id, state, legal_issue_key, checked_at, verdict_changed_at`;

export async function listClaims(contentId: string): Promise<ClaimRecord[]> {
  return (await query<Record<string, unknown>>('SELECT * FROM claims WHERE content_id = ?', [contentId])).map(claimFromRow);
}

export async function getClaim(id: string): Promise<ClaimRecord | null> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM claims WHERE id = ?', [id]);
  return rows.length ? claimFromRow(rows[0]) : null;
}

export async function getClaims(ids: string[]): Promise<ClaimRecord[]> {
  if (!ids.length) return [];
  return (await query<Record<string, unknown>>(`SELECT * FROM claims WHERE id IN (${placeholders(ids.length)})`, ids)).map(claimFromRow);
}

export async function insertClaim(c: ClaimRecord): Promise<void> {
  await exec(
    `INSERT INTO claims (${COLS}) VALUES (${placeholders(23)})`,
    [
      c.id, c.contentId, c.contentVersion, c.checkId, c.claimHash, c.sentence, c.claimText, c.anchorText, c.matchIndex, c.matchCount, c.claimType, c.subject,
      c.factsJson, c.verdict, c.reason, c.evidenceJson, c.rewrite, c.libraryId, c.inlineCommentId, c.state, c.legalIssueKey, toDb(c.checkedAt),
      c.verdictChangedAt ? toDb(c.verdictChangedAt) : null,
    ],
  );
}

/** A re-check of a claim already on file: refreshes what the check produced, keeps state, legal key and pinned comment. */
export async function refreshClaim(c: ClaimRecord): Promise<void> {
  await exec(
    `UPDATE claims SET content_version = ?, check_id = ?, sentence = ?, claim_text = ?, anchor_text = ?, match_index = ?, match_count = ?, claim_type = ?,
       subject = ?, facts_json = ?, verdict = ?, reason = ?, evidence_json = ?, rewrite = ?, library_id = ?, checked_at = ?, verdict_changed_at = ? WHERE id = ?`,
    [
      c.contentVersion, c.checkId, c.sentence, c.claimText, c.anchorText, c.matchIndex, c.matchCount, c.claimType, c.subject, c.factsJson, c.verdict, c.reason,
      c.evidenceJson, c.rewrite, c.libraryId, toDb(c.checkedAt), c.verdictChangedAt ? toDb(c.verdictChangedAt) : null, c.id,
    ],
  );
}

export interface VerdictUpdate {
  verdict: ClaimRecord['verdict'];
  reason: string;
  evidenceJson: string | null;
  rewrite: string | null;
  checkedAt: string;
  verdictChangedAt: string | null;
}
export async function updateVerdict(id: string, u: VerdictUpdate): Promise<void> {
  await exec(
    'UPDATE claims SET verdict = ?, reason = ?, evidence_json = ?, rewrite = ?, checked_at = ?, verdict_changed_at = ? WHERE id = ?',
    [u.verdict, u.reason, u.evidenceJson, u.rewrite, toDb(u.checkedAt), u.verdictChangedAt ? toDb(u.verdictChangedAt) : null, id],
  );
}

export async function setState(id: string, state: ClaimState, legalIssueKey?: string | null): Promise<void> {
  if (legalIssueKey === undefined) await exec('UPDATE claims SET state = ? WHERE id = ?', [state, id]);
  else await exec('UPDATE claims SET state = ?, legal_issue_key = ? WHERE id = ?', [state, legalIssueKey, id]);
}

export async function setInlineComment(id: string, commentId: string | null): Promise<void> {
  await exec('UPDATE claims SET inline_comment_id = ? WHERE id = ?', [commentId, id]);
}

export async function setContentVersion(contentId: string, version: number): Promise<void> {
  await exec('UPDATE claims SET content_version = ? WHERE content_id = ?', [version, contentId]);
}

export async function deleteClaims(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await exec(`DELETE FROM claims WHERE id IN (${placeholders(ids.length)})`, ids);
}

/** Open claims (not fixed or dismissed) that are not Supported, across pages, for the ledger. */
export async function listAtRisk(limit: number): Promise<ClaimRecord[]> {
  return (
    await query<Record<string, unknown>>(
      `SELECT * FROM claims WHERE verdict <> 'supported' AND state NOT IN ('fixed', 'dismissed') ORDER BY checked_at DESC ${limitTo(limit)}`,
      [],
    )
  ).map(claimFromRow);
}

export async function listByLibraryIds(ids: string[]): Promise<ClaimRecord[]> {
  if (!ids.length) return [];
  return (await query<Record<string, unknown>>(`SELECT * FROM claims WHERE library_id IN (${placeholders(ids.length)})`, ids)).map(claimFromRow);
}

/** Every claim still on a page (not 'fixed'), read in pages of 200 so no single SELECT is large (brief 13.10). */
export async function listClaimsForRematch(max = 2000): Promise<ClaimRecord[]> {
  const out: ClaimRecord[] = [];
  let after = '';
  while (out.length < max) {
    const page = (await query<Record<string, unknown>>(`SELECT * FROM claims WHERE id > ? AND state <> 'fixed' ORDER BY id ${limitTo(200)}`, [after])).map(claimFromRow);
    out.push(...page);
    if (page.length < 200) break;
    after = page[page.length - 1].id;
  }
  return out;
}

/** Background re-checks record when they last ran, also for claims whose result is unchanged (brief 6.6). */
export async function touchChecked(ids: string[], at: string): Promise<void> {
  if (!ids.length) return;
  await exec(`UPDATE claims SET checked_at = ? WHERE id IN (${placeholders(ids.length)})`, [toDb(at), ...ids]);
}

/**
 * Claims the scheduled sweep re-checks: every claim with evidence bound to it that is still on its page. Read in
 * pages of 300.
 */
export async function listTripwireClaimIds(max = 3000): Promise<string[]> {
  const out: string[] = [];
  let after = '';
  while (out.length < max) {
    const page = (
      await query<{ id: string }>(
        `SELECT DISTINCT b.claim_id AS id FROM bindings b JOIN claims c ON c.id = b.claim_id
         WHERE b.claim_id > ? AND c.state NOT IN ('fixed', 'dismissed') AND b.ref_kind IN ('jira_issue', 'jira_version', 'evidence')
         ORDER BY b.claim_id ${limitTo(300)}`,
        [after],
      )
    ).map((r) => String(r.id));
    out.push(...page);
    if (page.length < 300) break;
    after = page[page.length - 1];
  }
  return out;
}

/** Claims waiting for a legal decision (the Library tab's queue). */
export async function listWithLegal(): Promise<ClaimRecord[]> {
  return (await query<Record<string, unknown>>(`SELECT * FROM claims WHERE state = 'with_legal' ORDER BY legal_issue_key ${limitTo(100)}`, [])).map(claimFromRow);
}

/** Records a legal decision, only if the claim is still waiting: two reviewers can't both decide it. */
export async function decideClaim(id: string, state: ClaimState, libraryId: string | null): Promise<boolean> {
  return (await exec("UPDATE claims SET state = ?, library_id = ? WHERE id = ? AND state = 'with_legal'", [state, libraryId, id])) !== 0;
}

/** After its approval is retired, a claim goes back to open and can be sent to legal again. */
export async function reopenClaim(id: string): Promise<void> {
  await exec("UPDATE claims SET state = 'open', legal_issue_key = NULL, library_id = NULL WHERE id = ?", [id]);
}

/** The claims an approval covers: those bound to it, and those whose work item it was approved from. */
export async function claimsApprovedBy(libraryId: string, legalIssueKey: string | null): Promise<ClaimRecord[]> {
  return (
    await query<Record<string, unknown>>('SELECT * FROM claims WHERE library_id = ? OR (legal_issue_key = ? AND state IN (\'approved\', \'approved_rewrite\'))', [libraryId, legalIssueKey])
  ).map(claimFromRow);
}
