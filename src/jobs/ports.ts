import type { ExtractionResult } from '../atlassian/llm';
import type { Binding, JiraItem, JiraVersion, LibraryEntry, RegisterEntry } from '../engine/types';
import type { CheckRecord, ClaimRecord } from '../shared/records';
import type { Settings } from '../shared/settings';
import type { EventKind } from '../data/events';
import type { FinishInfo } from '../data/checks';
import type { VerdictUpdate } from '../data/claims';

// Ports for the check pipeline and re-verify. The real ones are wired in wiring.ts; tests use fakes.

export interface Store {
  getCheck(id: string): Promise<CheckRecord | null>;
  markRunning(id: string): Promise<void>;
  finishCheck(id: string, f: FinishInfo): Promise<void>;
  countAiChecksSince(iso: string): Promise<number>;
  listClaims(contentId: string): Promise<ClaimRecord[]>;
  getClaims(ids: string[]): Promise<ClaimRecord[]>;
  insertClaim(c: ClaimRecord): Promise<void>;
  refreshClaim(c: ClaimRecord): Promise<void>;
  updateVerdict(id: string, u: VerdictUpdate): Promise<void>;
  deleteClaims(ids: string[]): Promise<void>;
  listBindingsFor(ids: string[]): Promise<Map<string, Binding[]>>;
  replaceBindings(claimId: string, b: Binding[]): Promise<void>;
  deleteBindingsFor(ids: string[]): Promise<void>;
  insertEvent(e: { at: string; kind: EventKind; claimId?: string | null; contentId?: string | null; detail?: Record<string, unknown> | null; actor?: string | null }): Promise<void>;
  listEvidence(): Promise<RegisterEntry[]>;
  listApproved(): Promise<LibraryEntry[]>;
  loadSettings(): Promise<Settings>;
}

/** Jira evidence reads (asApp, brief 7.4 and 24). */
export interface JiraPort {
  searchCandidates(subject: string, projects: string[]): Promise<JiraItem[]>;
  listEpicSubjects(projects: string[]): Promise<string[]>;
  getItems(ids: string[]): Promise<JiraItem[]>;
  getProjectVersions(keys: string[]): Promise<JiraVersion[]>;
  getVersionsByIds(ids: string[]): Promise<JiraVersion[]>;
}

export interface LlmPort {
  extract(text: string, today: string, model: string): Promise<ExtractionResult>;
}

export interface Deps {
  store: Store;
  jira: JiraPort;
  llm: LlmPort;
  newId(): string;
}
