import { currentVersionByProject } from '../engine/versions';
import type { Pool } from '../engine/bind';
import type { Binding, Claim, Ctx, JiraItem, JiraVersion, LibraryEntry, RegisterEntry } from '../engine/types';
import { companyFor } from '../shared/company';
import { parseFacts } from '../shared/panel';
import type { ClaimRecord } from '../shared/records';
import { policyOf } from '../shared/settings';
import type { Settings } from '../shared/settings';
import type { JiraPort } from './ports';

// Shared by the check consumer and re-verify: build the evidence pool and the verification context.

export function buildCtx(settings: Settings, today: string, versions: JiraVersion[], sentence = ''): Ctx {
  return {
    today,
    regions: settings.regions,
    euConsumerFacing: settings.euConsumerFacing,
    policy: policyOf(settings),
    currentVersionByProject: currentVersionByProject(versions),
    company: companyFor(settings.companyName, sentence),
  };
}

/** The claim as the verifiers need it, rebuilt from its stored row (brief 8: facts_json, anchor_text, match_index). */
export function claimFromRecord(r: ClaimRecord): Claim {
  const facts = parseFacts(r.factsJson);
  const start = facts.position ?? 0;
  return {
    claimText: r.claimText,
    sentence: r.sentence,
    start,
    end: start + r.claimText.length,
    type: r.claimType,
    subject: r.subject,
    facts,
    confidence: 1,
    source: 'both',
    anchor: r.anchorText ? { anchorText: r.anchorText, matchIndex: r.matchIndex ?? 0, matchCount: r.matchCount ?? 1 } : null,
  };
}

export interface PoolInput {
  /** Items already fetched (for example the search candidates). */
  items: JiraItem[];
  /** Every binding of every claim being verified: tells us which issues and versions are still missing. */
  bindings: Binding[];
  register: RegisterEntry[];
  library: LibraryEntry[];
}

/** Fetches what the bindings refer to but we don't have yet, plus the versions of every project involved. */
export async function buildPool(jira: JiraPort, input: PoolInput): Promise<Pool> {
  const have = new Map(input.items.map((i) => [i.id, i]));
  const libBindings = input.bindings.flatMap((b) => (b.refKind === 'library' ? input.library.find((l) => l.id === b.refId)?.bindings ?? [] : []));
  const wanted = [...input.bindings, ...libBindings.map((b) => ({ ...b, source: 'library' as const }))];
  const missingIssues = Array.from(new Set(wanted.filter((b) => b.refKind === 'jira_issue' && !have.has(b.refId)).map((b) => b.refId)));
  for (const i of await jira.getItems(missingIssues)) have.set(i.id, i);
  const items = Array.from(have.values());

  const projects = Array.from(new Set(items.map((i) => i.projectKey).filter(Boolean)));
  const versions = new Map((await jira.getProjectVersions(projects)).map((v) => [v.id, v]));
  const missingVersions = Array.from(new Set(wanted.filter((b) => b.refKind === 'jira_version' && !versions.has(b.refId)).map((b) => b.refId)));
  for (const v of await jira.getVersionsByIds(missingVersions)) versions.set(v.id, v);

  return { items, versions: Array.from(versions.values()), register: input.register, library: input.library };
}

/**
 * Version bindings that came from a work item's fix versions follow the item: drop the automatic ones and
 * derive them again from the item's current fix versions. Without this a claim keeps the version the item
 * used to have, and the reverse index (brief 10.5: "which claims depend on version X?") goes stale.
 */
export function refreshAutoVersionBindings(bindings: Binding[], items: JiraItem[]): Binding[] {
  const out = bindings.filter((b) => !(b.refKind === 'jira_version' && b.source === 'auto'));
  const have = new Set(out.map((b) => `${b.refKind}:${b.refId}`));
  for (const b of bindings) {
    if (b.refKind !== 'jira_issue') continue;
    for (const v of items.find((i) => i.id === b.refId)?.fixVersionIds ?? []) {
      const key = `jira_version:${v}`;
      if (!have.has(key)) {
        have.add(key);
        out.push({ refKind: 'jira_version', refId: v, source: 'auto' });
      }
    }
  }
  return out;
}

export const sameBindings = (a: Binding[], b: Binding[]): boolean => {
  const k = (x: Binding[]) => x.map((y) => `${y.refKind}:${y.refId}:${y.source}`).sort().join('|');
  return k(a) === k(b);
};
