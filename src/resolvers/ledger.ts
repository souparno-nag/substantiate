import type Resolver from '@forge/resolver';
import * as confluence from '../atlassian/confluence';
import * as jira from '../atlassian/jira';
import { ledgerCopy, sampleCopy } from '../copy/strings';
import { getCheckOwners, getCheckTimes } from '../data/checks';
import { claimIdsByRef, listBindingsFor, replaceBindings } from '../data/bindings';
import { listAtRisk, listByLibraryIds, listClaimsForRematch, listTripwireClaimIds } from '../data/claims';
import { listEvidence, updateEvidence } from '../data/evidence';
import { insertEvent, listEvents } from '../data/events';
import { listLibrary } from '../data/library';
import { loadSettings, saveSettings } from '../data/settings';
import { realDeps } from '../jobs/wiring';
import { enqueueTripwires } from '../jobs/queue';
import { reverifyClaims } from '../jobs/reverify';
import { describeError, isConsentError, orConsent } from '../shared/errors';
import * as ledger from './ledgerFlows';
import * as legal from './legalFlows';
import type { LegalPorts } from './legalFlows';
import { randomUUID } from 'crypto';
import { claimsApprovedBy, decideClaim, getClaim, listWithLegal, reopenClaim, setState } from '../data/claims';
import { getLibraryByIds, insertApproval, retireApproval } from '../data/library';
import type { LedgerPorts } from './ledgerFlows';
import type { EvidenceForm } from '../shared/evidenceForm';
import type { Settings } from '../shared/settings';
import { deleteSetting, getSetting, upsertSetting, runMigrations } from '../data/db';
import { deleteEvidenceById, evidenceTableExists, findEvidenceIdByTitle, insertEvidence } from '../data/evidence';
import { loadSample, removeSample, sampleStatus } from '../sample/acme';
import type { RemoveResult, SampleResult, SettingsPort } from '../sample/acme';

// Ledger resolvers (asUser; evidence re-verification reads Jira asApp, brief 7.4): the Load sample card and the five tabs.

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

export function portsFor(): LedgerPorts {
  const deps = realDeps();
  return {
    now: () => new Date().toISOString(),
    store: {
      listAtRisk,
      listTripwireClaimIds: () => listTripwireClaimIds(),
      getCheckOwners,
      getCheckTimes,
      listLibrary,
      listClaimsByLibraryIds: listByLibraryIds,
      listEvidence,
      insertEvidence,
      updateEvidence,
      deleteEvidence: deleteEvidenceById,
      claimIdsByRef,
      listClaimsForRematch: () => listClaimsForRematch(),
      listBindingsFor,
      replaceBindings,
      listEvents,
      insertEvent,
      loadSettings,
      saveSettings,
    },
    confluence: { getPageTitles: confluence.getPageTitles },
    jira: { visibleIssueIds: jira.visibleIssueIds, visibleProjectKeys: jira.visibleProjectKeys, listAllProjects: jira.listAllProjects },
    reverify: (ids, actor) => reverifyClaims(deps, ids, new Date().toISOString(), actor, 'evidence'),
    enqueueTripwires,
  };
}

function legalPorts(): LegalPorts {
  const deps = realDeps();
  return {
    now: () => new Date().toISOString(),
    newId: randomUUID,
    store: {
      listWithLegal,
      getClaim,
      decideClaim,
      setState: (id, state) => setState(id, state),
      reopenClaim,
      listBindingsFor,
      replaceBindings,
      insertApproval,
      getLibraryByIds,
      retireApproval,
      claimsApprovedBy: (entry) => claimsApprovedBy(entry.id, entry.legalIssueKey ?? null),
      insertEvent,
    },
    confluence: { getPageMeta: (id) => confluence.getPageMeta(id).catch(orConsent(null)), getPageTitles: confluence.getPageTitles },
    jira: {
      visibleIssueIds: jira.visibleIssueIds,
      visibleProjectKeys: jira.visibleProjectKeys,
      issueUrls: jira.issueUrls,
      addComment: jira.addComment,
      moveToDone: async (key) => !!(await jira.moveToCategory(key, 'done')),
    },
    reverify: (ids, actor) => reverifyClaims(deps, ids, new Date().toISOString(), actor),
  };
}

/** Wraps a handler so an unexpected error becomes a short message (no page text in logs). */
async function guarded<T>(name: string, f: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await f();
  } catch (e) {
    if (isConsentError(e)) throw e;
    console.error(name, 'failed', describeError(e));
    return { ok: false, error: ledgerCopy.loadFailed };
  }
}
const actorOf = (c: unknown) => ({ accountId: (c as { accountId?: string }).accountId ?? null });

/** The loader and Remove sample write settings too; log it. A failure to log never fails the action. */
async function logSampleSettings(before: Settings, context: unknown): Promise<void> {
  try {
    await ledger.logSettingsChange(portsFor(), before, await loadSettings(), actorOf(context));
  } catch (e) {
    console.error('logSampleSettings failed', describeError(e));
  }
}

export function defineLedger(resolver: Resolver): void {
  resolver.define('ledgerAtRisk', () => guarded('ledgerAtRisk', async () => ({ ok: true as const, ...(await ledger.atRisk(portsFor())) })));
  resolver.define('runTripwires', ({ context }) =>
    guarded('runTripwires', async () => ({ ok: true as const, ...(await ledger.runTripwires(portsFor(), actorOf(context))) })),
  );
  resolver.define('ledgerLibrary', () => guarded('ledgerLibrary', async () => ({ ok: true as const, rows: await ledger.libraryRows(portsFor()) })));
  resolver.define('legalQueue', () => guarded('legalQueue', async () => ({ ok: true as const, rows: await legal.legalQueue(legalPorts()) })));
  resolver.define('decideClaim', ({ payload, context }) => guarded('decideClaim', () => legal.decide(legalPorts(), (payload ?? {}) as legal.DecisionInput, actorOf(context))));
  resolver.define('retireApproval', ({ payload, context }) =>
    guarded('retireApproval', () => legal.retire(legalPorts(), (payload as { id?: unknown })?.id, actorOf(context))),
  );
  resolver.define('ledgerEvidence', () => guarded('ledgerEvidence', async () => ({ ok: true as const, entries: await listEvidence() })));
  resolver.define('saveRegisterEntry', ({ payload, context }) => {
    const p = (payload ?? {}) as { id?: unknown; form?: Partial<EvidenceForm> };
    return guarded('saveRegisterEntry', () => ledger.saveRegisterEntry(portsFor(), typeof p.id === 'string' && p.id ? p.id : null, p.form ?? {}, actorOf(context)));
  });
  resolver.define('deleteRegisterEntry', ({ payload, context }) =>
    guarded('deleteRegisterEntry', () => ledger.deleteRegisterEntry(portsFor(), String((payload as { id?: unknown })?.id ?? ''), actorOf(context))),
  );
  resolver.define('ledgerActivity', () =>
    guarded('ledgerActivity', async () => {
      const out = await ledger.activityRows(portsFor());
      // Counts only: tells a missing row on screen apart from one that was never stored.
      console.log(`activity rows ${out.rows.length}, site-wide ${out.rows.filter((r) => !r.page).length}`);
      return { ok: true as const, ...out };
    }),
  );
  resolver.define('getSettingsView', () => guarded('getSettingsView', async () => ({ ok: true as const, ...(await ledger.settingsView(portsFor())) })));
  resolver.define('saveSettingsForm', ({ payload, context }) =>
    guarded('saveSettingsForm', () => ledger.saveSettingsForm(portsFor(), (payload ?? {}) as Partial<Record<keyof Settings, unknown>>, actorOf(context))),
  );

  resolver.define('listSampleTargets', async () => {
    const [projects, spaces] = await Promise.all([jira.listProjects(), confluence.listSpaces()]);
    return { projects: projects.eligible, skipped: projects.skipped, spaces, status: await sampleStatus(settingsPort).catch(() => null) };
  });

  resolver.define('sampleStatus', async () => sampleStatus(settingsPort));

  resolver.define('removeSample', async ({ context }): Promise<RemoveSampleResponse> => {
    try {
      const before = await loadSettings();
      const result = await removeSample({
        ports: { deleteIssue: jira.deleteIssue, removeVersion: jira.removeVersion, deletePage: confluence.deletePage, deleteEvidence: deleteEvidenceById, findIssueBySummary: jira.findIssueBySummary },
        settings: settingsPort,
      });
      for (const f of result.failed) console.error('removeSample could not delete', f.kind, f.why);
      await logSampleSettings(before, context);
      return { ok: true, result };
    } catch (e) {
      console.error('removeSample failed', e instanceof Error ? e.message : 'unknown');
      return { ok: false, error: sampleCopy.errorTitle };
    }
  });

  resolver.define('loadSample', async ({ payload, context }): Promise<LoadSampleResponse> => {
    const p = payload as { projectKey?: string; spaceId?: string };
    if (!p.projectKey || !p.spaceId) return { ok: false, error: sampleCopy.errorTitle };
    try {
      // The register table must exist; migrations are idempotent.
      if (!(await evidenceTableExists())) await runMigrations();
      const before = await loadSettings();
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
      await logSampleSettings(before, context);
      return { ok: true, result };
    } catch (e) {
      // Ids and statuses only; never page text (brief 6.10).
      const status = e instanceof jira.JiraError ? e.status : 0;
      console.error('loadSample failed', status, e instanceof Error ? e.message : 'unknown');
      return { ok: false, error: status === 403 || status === 401 ? sampleCopy.needAdmin : sampleCopy.errorTitle };
    }
  });
}
