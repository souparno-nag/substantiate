import type { Facts, ClaimType, FlatDoc, Verdict } from '../engine/types';

// Row shapes shared by the data layer, resolvers and pure helpers (brief 8).

/** `approved_rewrite`: legal approved the suggested wording, not the wording on the page (brief 24). 16 characters, the column's limit. */
export type ClaimState = 'open' | 'fixed' | 'dismissed' | 'with_legal' | 'approved' | 'approved_rewrite' | 'rejected';
export const RESOLVED_STATES: ClaimState[] = ['fixed', 'dismissed'];

export interface ClaimRecord {
  id: string;
  contentId: string;
  contentVersion: number | null;
  checkId: string;
  claimHash: string;
  sentence: string;
  claimText: string;
  anchorText: string | null;
  matchIndex: number | null;
  matchCount: number | null;
  claimType: ClaimType;
  subject: string | null;
  factsJson: string | null;
  verdict: Verdict;
  reason: string;
  evidenceJson: string | null;
  rewrite: string | null;
  libraryId: string | null;
  inlineCommentId: string | null; // 'failed' if anchoring failed
  state: ClaimState;
  legalIssueKey: string | null;
  checkedAt: string; // ISO
  verdictChangedAt: string | null;
}

export type CheckStatus = 'queued' | 'running' | 'done' | 'failed';
export interface CheckRecord {
  id: string;
  contentId: string;
  contentKind: 'page' | 'text';
  contentVersion: number | null;
  flatJson: string | null;
  status: CheckStatus;
  mode: 'ai' | 'basic' | null;
  error: string | null;
  requestedBy: string | null;
  ownerIds: string | null;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  startedAt: string; // ISO
  finishedAt: string | null;
}

/** Stored in `claims.facts_json`: the engine's facts plus where the claim sits on the page. */
export type StoredFacts = Facts & { position?: number };

/** Details of a finished check, kept in the `check_done` event (no column for them in brief 8). */
export interface CheckDoneDetail {
  checkId: string;
  claims: number;
  mode: 'ai' | 'basic';
  basicReason: 'cap' | 'llm' | null;
  cap: number | null;
  truncatedAt: number | null; // max_page_chars when the page was cut, else null
}

/** The sentinel user binding meaning "no evidence for this claim" (Change evidence → None). */
export const NONE_BINDING = { refKind: 'evidence', refId: 'none' } as const;

/** What `startCheck` saves in `checks.flat_json` for the consumer (brief 7.3): the title, the flattened page and where it was cut. */
export interface StoredFlat {
  title: string;
  flat: FlatDoc;
  truncatedAt: number | null;
}
