import { fromDb } from '../shared/time';
import type { CheckRecord, ClaimRecord } from '../shared/records';
import type { ClaimType, EvidenceKind, RegisterEntry, Verdict } from '../engine/types';
import type { LibraryEntry } from '../engine/types';

// Row → object mappers (pure). Column names are those of brief 8.

type Row = Record<string, unknown>;
const s = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** DATE columns come back as a string or a Date; the engine wants YYYY-MM-DD. */
/** A YYYY-MM-DD string as it is, else null: no time zone is ever applied to a calendar date. */
export const calendarDate = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function dateOnly(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

export function claimFromRow(r: Row): ClaimRecord {
  return {
    id: String(r.id),
    contentId: String(r.content_id),
    contentVersion: n(r.content_version),
    checkId: String(r.check_id),
    claimHash: String(r.claim_hash),
    sentence: String(r.sentence ?? ''),
    claimText: String(r.claim_text),
    anchorText: s(r.anchor_text),
    matchIndex: n(r.match_index),
    matchCount: n(r.match_count),
    claimType: String(r.claim_type) as ClaimType,
    subject: s(r.subject),
    factsJson: s(r.facts_json),
    verdict: String(r.verdict) as Verdict,
    reason: String(r.reason ?? ''),
    evidenceJson: s(r.evidence_json),
    rewrite: s(r.rewrite),
    libraryId: s(r.library_id),
    inlineCommentId: s(r.inline_comment_id),
    state: String(r.state) as ClaimRecord['state'],
    legalIssueKey: s(r.legal_issue_key),
    checkedAt: fromDb(r.checked_at as string) ?? new Date(0).toISOString(),
    verdictChangedAt: fromDb(r.verdict_changed_at as string | null),
  };
}

export function checkFromRow(r: Row): CheckRecord {
  return {
    id: String(r.id),
    contentId: String(r.content_id),
    contentKind: String(r.content_kind) as CheckRecord['contentKind'],
    contentVersion: n(r.content_version),
    flatJson: s(r.flat_json),
    status: String(r.status) as CheckRecord['status'],
    mode: s(r.mode) as CheckRecord['mode'],
    error: s(r.error),
    requestedBy: s(r.requested_by),
    ownerIds: s(r.owner_ids),
    model: s(r.model),
    tokensIn: n(r.tokens_in),
    tokensOut: n(r.tokens_out),
    startedAt: fromDb(r.started_at as string) ?? new Date(0).toISOString(),
    finishedAt: fromDb(r.finished_at as string | null),
  };
}

export function evidenceFromRow(r: Row): RegisterEntry & { confluencePageId: string | null } {
  return {
    id: String(r.id),
    kind: String(r.kind) as EvidenceKind,
    claimType: String(r.claim_type) as ClaimType,
    title: String(r.title),
    subject: s(r.subject),
    standard: s(r.standard),
    valueNum: n(r.value_num),
    valueUnit: s(r.value_unit),
    valueText: s(r.value_text),
    versionTested: s(r.version_tested),
    asOf: calendarDate(r.as_of_day) ?? dateOnly(r.as_of),
    validUntil: calendarDate(r.valid_until_day) ?? dateOnly(r.valid_until),
    flags: (s(r.flags) ?? '').split(',').map((f) => f.trim()).filter(Boolean),
    sourceUrl: s(r.source_url),
    confluencePageId: s(r.confluence_page_id),
  };
}

export function libraryFromRow(r: Row): LibraryEntry {
  let bindings: LibraryEntry['bindings'] = [];
  try {
    const b = JSON.parse(String(r.bindings_json ?? '[]')) as Array<{ ref_kind: string; ref_id: string }>;
    bindings = b.map((x) => ({ refKind: x.ref_kind as LibraryEntry['bindings'][number]['refKind'], refId: String(x.ref_id) }));
  } catch {
    bindings = [];
  }
  return {
    id: String(r.id),
    canonicalText: String(r.canonical_text),
    claimType: String(r.claim_type) as ClaimType,
    bindings,
    status: String(r.status) as LibraryEntry['status'],
    approvedBy: s(r.approved_by),
    approvedAt: fromDb(r.approved_at as string | null),
    legalIssueKey: s(r.legal_issue_key),
  };
}
