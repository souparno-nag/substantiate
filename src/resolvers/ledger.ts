import type Resolver from '@forge/resolver';
import * as confluence from '../atlassian/confluence';
import * as jira from '../atlassian/jira';
import { sampleCopy } from '../copy/strings';
import { upsertSetting, runMigrations } from '../data/db';
import { evidenceTableExists, findEvidenceIdByTitle, insertEvidence } from '../data/evidence';
import { loadSample } from '../sample/acme';
import type { SampleResult } from '../sample/acme';

// Ledger resolvers (asUser). M1 only has the Load sample card; the rest of the ledger is M3.

export interface LoadSampleResponse {
  ok: boolean;
  result?: SampleResult;
  error?: string;
}

export function defineLedger(resolver: Resolver): void {
  resolver.define('listSampleTargets', async () => {
    const [projects, spaces] = await Promise.all([jira.listProjects(), confluence.listSpaces()]);
    return { projects, spaces };
  });

  resolver.define('loadSample', async ({ payload }): Promise<LoadSampleResponse> => {
    const p = payload as { projectKey?: string; spaceId?: string };
    if (!p.projectKey || !p.spaceId) return { ok: false, error: sampleCopy.errorTitle };
    try {
      // The register table must exist; migrations are idempotent.
      if (!(await evidenceTableExists())) await runMigrations();
      const now = new Date(); // outside the engine: the loader is allowed the real clock
      const nowIso = now.toISOString();
      const result = await loadSample(
        {
          today: nowIso.slice(0, 10),
          jira,
          confluence,
          register: { findIdByTitle: findEvidenceIdByTitle, insert: (e) => insertEvidence(e, nowIso) },
          settings: { set: upsertSetting },
        },
        { projectKey: p.projectKey, spaceId: p.spaceId },
      );
      return { ok: true, result };
    } catch (e) {
      // Ids and statuses only; never page text (brief 6.10).
      const status = e instanceof jira.JiraError ? e.status : 0;
      console.error('loadSample failed', status, e instanceof Error ? e.message : 'unknown');
      return { ok: false, error: status === 403 || status === 401 ? sampleCopy.needAdmin : sampleCopy.errorTitle };
    }
  });
}
