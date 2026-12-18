import type Resolver from '@forge/resolver';
import * as confluence from '../atlassian/confluence';
import * as jira from '../atlassian/jira';
import { sampleCopy } from '../copy/strings';
import { deleteSetting, getSetting, upsertSetting, runMigrations } from '../data/db';
import { deleteEvidenceById, evidenceTableExists, findEvidenceIdByTitle, insertEvidence } from '../data/evidence';
import { loadSample, removeSample, sampleStatus } from '../sample/acme';
import type { RemoveResult, SampleResult, SettingsPort } from '../sample/acme';

// Ledger resolvers (asUser). M1 only has the Load sample card; the rest of the ledger is M3.

export interface LoadSampleResponse {
  ok: boolean;
  result?: SampleResult;
  error?: string;
}

export interface RemoveSampleResponse {
  ok: boolean;
  result?: RemoveResult;
  error?: string;
}

const settingsPort: SettingsPort = { get: getSetting, set: upsertSetting, clear: deleteSetting };

export function defineLedger(resolver: Resolver): void {
  resolver.define('listSampleTargets', async () => {
    const [projects, spaces] = await Promise.all([jira.listProjects(), confluence.listSpaces()]);
    return { projects: projects.eligible, skipped: projects.skipped, spaces, status: await sampleStatus(settingsPort).catch(() => null) };
  });

  resolver.define('sampleStatus', async () => sampleStatus(settingsPort));

  resolver.define('removeSample', async (): Promise<RemoveSampleResponse> => {
    try {
      const result = await removeSample({
        ports: { deleteIssue: jira.deleteIssue, removeVersion: jira.removeVersion, deletePage: confluence.deletePage, deleteEvidence: deleteEvidenceById, findIssueBySummary: jira.findIssueBySummary },
        settings: settingsPort,
      });
      return { ok: true, result };
    } catch (e) {
      console.error('removeSample failed', e instanceof Error ? e.message : 'unknown');
      return { ok: false, error: sampleCopy.errorTitle };
    }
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
          settings: settingsPort,
        },
        { projectKey: p.projectKey, spaceId: p.spaceId },
      );
      // Suggested wording ("{company} has a SOC 2 report") needs a name; the sample is Acme Notes.
      if (!(await getSetting('company_name'))) await upsertSetting('company_name', sampleCopy.company);
      return { ok: true, result };
    } catch (e) {
      // Ids and statuses only; never page text (brief 6.10).
      const status = e instanceof jira.JiraError ? e.status : 0;
      console.error('loadSample failed', status, e instanceof Error ? e.message : 'unknown');
      return { ok: false, error: status === 403 || status === 401 ? sampleCopy.needAdmin : sampleCopy.errorTitle };
    }
  });
}
