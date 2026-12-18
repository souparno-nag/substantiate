import type { Bundle, Claim, ClaimType, Facts, JiraItem, JiraVersion, RegisterEntry } from '../../src/engine/types';
import { ctxFor } from './pipeline';

export function mkClaim(type: ClaimType, claimText: string, subject: string | null, facts: Facts = {}): Claim {
  return { claimText, sentence: claimText, start: 0, end: claimText.length, type, subject, facts, confidence: 1, source: 'detector', anchor: null };
}
export const ver = (id: string, name: string, released: boolean, releaseDate: string | null, projectKey = 'ACME'): JiraVersion => ({ id, name, projectKey, released, releaseDate });
export const item = (over: Partial<JiraItem> = {}): JiraItem => ({
  id: '1', key: 'ACME-1', summary: 'Smart Export', issueType: 'Epic', projectKey: 'ACME', statusName: 'In Progress', statusCategory: 'indeterminate',
  resolutionDate: null, fixVersionIds: [], ...over,
});
export const reg = (over: Partial<RegisterEntry> = {}): RegisterEntry => ({
  id: 'r1', kind: 'note', claimType: 'environmental', title: 'Entry', subject: null, standard: null, valueNum: null, valueUnit: null, valueText: null,
  versionTested: null, asOf: null, validUntil: null, flags: [], sourceUrl: null, ...over,
});
export const bundle = (over: Partial<Bundle> = {}): Bundle => ({ jiraItems: [], versions: [], register: [], ...over });
export const ctx = (versions: JiraVersion[] = [], over = {}) => ctxFor(versions, over);
