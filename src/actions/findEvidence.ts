import { actionCopy } from '../copy/strings';
import { tokens } from '../engine/bind';
import type { EvidenceLine, JiraItem, JiraVersion, RegisterEntry } from '../engine/types';
import { itemLine, registerLine, versionLine } from '../engine/verify/common';
import type { ActionResult } from '../shared/actionResult';
import { evidenceOut } from '../shared/actionResult';
import { isConsentError } from '../shared/errors';
import type { Settings } from '../shared/settings';
import { buildCtx } from '../jobs/evidence';

// find-evidence (brief 12.2): register entries, Jira work items and versions about a subject, with the user's own
// Jira permissions. It lists what is on file and says nothing about whether a claim is supported.

export interface FindEvidencePorts {
  now(): string;
  store: { listEvidence(): Promise<RegisterEntry[]>; loadSettings(): Promise<Settings> };
  jira: {
    searchCandidates(subject: string, projects: string[]): Promise<JiraItem[]>;
    getVersionsByIds(ids: string[]): Promise<JiraVersion[]>;
    searchVersions(query: string, projects: string[]): Promise<JiraVersion[]>;
  }; // all asUser
}

/** Share of the query's words an entry mentions. A bare number ("2" in "SOC 2") is not enough on its own. */
function score(query: string[], e: RegisterEntry): number {
  const have = new Set(tokens([e.title, e.subject, e.standard, e.valueUnit, e.valueText].filter(Boolean).join(' ')));
  const hits = query.filter((t) => have.has(t));
  return hits.some((t) => !/^\d+$/.test(t)) ? hits.length / query.length : 0;
}

export async function findEvidence(ports: FindEvidencePorts, input: { query?: unknown }): Promise<ActionResult> {
  const query = typeof input.query === 'string' ? input.query.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
  if (query.length < 2) return { summary: actionCopy.noQuery };
  const [settings, register] = await Promise.all([ports.store.loadSettings(), ports.store.listEvidence()]);
  const words = tokens(query);
  const entries = register
    .map((e) => ({ e, s: score(words, e) }))
    .filter((x) => x.s >= 0.5)
    .sort((a, b) => b.s - a.s)
    .slice(0, 10);

  let jiraFailed = false;
  const soft = <T>(p: Promise<T[]>): Promise<T[]> =>
    p.catch((e: unknown) => {
      if (isConsentError(e)) throw e;
      jiraFailed = true;
      return [];
    });
  const [items, named] = await Promise.all([soft(ports.jira.searchCandidates(query, settings.evidenceProjects)), soft(ports.jira.searchVersions(query, settings.evidenceProjects))]);
  const fixed = await soft(ports.jira.getVersionsByIds(Array.from(new Set(items.flatMap((i) => i.fixVersionIds)))));

  const ctx = buildCtx(settings, ports.now().slice(0, 10), []);
  const lines: EvidenceLine[] = [];
  const listed = new Set<string>();
  const addVersion = (v: JiraVersion) => {
    if (!listed.has(v.id)) lines.push(versionLine(v, ctx));
    listed.add(v.id);
  };
  // Each work item is followed by its releases.
  for (const i of items) {
    lines.push(itemLine(i, ctx));
    for (const id of i.fixVersionIds) fixed.filter((v) => v.id === id).forEach(addVersion);
  }
  named.slice(0, 10).forEach(addVersion);
  lines.push(...entries.map((x) => registerLine(x.e)));

  return {
    summary: lines.length ? actionCopy.evidenceFound(lines.length, query) : actionCopy.evidenceNone(query),
    evidence: lines.map(evidenceOut),
    notices: jiraFailed ? [actionCopy.jiraUnavailable] : [],
  };
}
