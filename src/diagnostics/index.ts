// Throwaway M0 spikes. Delete this folder after M0.
import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { Queue } from '@forge/events';
import { createInlineComment } from '../atlassian/confluence';
import { reportClaimsSpike } from '../atlassian/llm';
import * as twg from '../atlassian/twg';
import { countEventsByKind } from '../data/events';
import { portsFor } from '../resolvers/ledger';
import { eventDiagnostics } from '../resolvers/ledgerFlows';
import { listMigrations, upsertSetting, getSetting } from '../data/db';
import { diag, sampleParagraph } from '../copy/strings';

function guard(): void {
  if (getAppContext().environmentType === 'PRODUCTION') throw new Error(diag.notAllowed);
}

type Ctx = { cloudId?: string };

export function defineDiagnostics(resolver: Resolver): void {
  resolver.define('diagInlineComment', async ({ payload }) => {
    guard();
    const p = payload as { pageId: string; anchorText: string; commentText: string };
    return createInlineComment(p.pageId, p.anchorText, p.commentText);
  });

  resolver.define('diagChat', async ({ payload }) => {
    guard();
    const p = payload as { text?: string };
    const today = new Date().toISOString().slice(0, 10); // throwaway spike only; the engine takes today as a parameter
    return reportClaimsSpike(p.text || sampleParagraph, today);
  });

  resolver.define('diagMigrate', async () => {
    guard();
    const jobId = await new Queue({ key: 'migrate' }).push({ body: { reason: 'diagnostics' } });
    return { queued: true, jobId };
  });

  resolver.define('diagEvents', async () => {
    guard();
    return eventDiagnostics(portsFor(), countEventsByKind);
  });

  resolver.define('diagMigrationStatus', async () => {
    guard();
    return { applied: await listMigrations() };
  });

  resolver.define('diagInsertSelect', async () => {
    guard();
    const value = new Date().toISOString();
    await upsertSetting('diag_spike', value);
    return { wrote: value, read: await getSetting('diag_spike') };
  });

  resolver.define('diagEcho', async () => {
    guard();
    return twg.echo();
  });

  resolver.define('diagPageOwners', async ({ payload, context }) => {
    guard();
    const cloudId = (context as Ctx).cloudId;
    if (!cloudId) throw new Error('No cloudId in context');
    return twg.pageOwners(cloudId, (payload as { pageId: string }).pageId);
  });
}
