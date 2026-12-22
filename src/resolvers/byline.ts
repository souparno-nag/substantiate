import { randomUUID } from 'crypto';
import { Queue } from '@forge/events';
import type Resolver from '@forge/resolver';
import * as confluence from '../atlassian/confluence';
import * as jira from '../atlassian/jira';
import { pageOwnerIds } from '../atlassian/twg';
import * as bindings from '../data/bindings';
import * as checks from '../data/checks';
import * as claims from '../data/claims';
import * as evidence from '../data/evidence';
import * as events from '../data/events';
import * as library from '../data/library';
import { loadSettings } from '../data/settings';
import { realDeps } from '../jobs/wiring';
import { reverifyClaims } from '../jobs/reverify';
import { panelCopy } from '../copy/strings';
import { describeError, isConsentError, orConsent } from '../shared/errors';
import * as flows from './flows';
import type { FlowPorts } from './flows';

// Byline panel resolvers (brief 7.3, 11.3). The page comes from the invocation context, never from the payload.

/** Also used by the Rovo actions that act on a page's claims. */
export function portsFor(cloudId: string | null = null): FlowPorts {
  const deps = realDeps();
  return {
    now: () => new Date().toISOString(),
    newId: randomUUID,
    store: {
      getClaim: claims.getClaim,
      listClaims: claims.listClaims,
      setState: claims.setState,
      setInlineComment: claims.setInlineComment,
      setContentVersion: claims.setContentVersion,
      insertEvent: events.insertEvent,
      latestCheck: checks.latestCheck,
      latestDoneCheck: checks.latestDoneCheck,
      getCheck: checks.getCheck,
      insertCheck: checks.insertCheck,
      setCheckVersion: checks.setCheckVersion,
      checkDoneDetail: events.checkDoneDetail,
      replaceBindings: bindings.replaceBindings,
      listBindingsFor: bindings.listBindingsFor,
      getEvidenceByIds: evidence.getEvidenceByIds,
      listEvidence: evidence.listEvidence,
      getLibraryByIds: library.getLibraryByIds,
      getLibraryByLegalKeys: library.getLibraryByLegalKeys,
      listDecisions: events.listDecisions,
      loadSettings,
    },
    confluence: {
      getPage: confluence.getPage,
      getPageMeta: (id) => confluence.getPageMeta(id).catch(orConsent(null)),
      updatePage: confluence.updatePage,
      createPinnedComment: confluence.createPinnedComment,
      deletePinnedComment: confluence.deletePinnedComment,
    },
    jira: {
      visibleIssueIds: jira.visibleIssueIds,
      visibleProjectKeys: jira.visibleProjectKeys,
      visibleVersionIds: jira.visibleVersionIds,
      searchPicker: jira.searchPicker,
      createLegalIssue: jira.createLegalIssue,
    },
    graph: { pageOwners: (pageId) => pageOwnerIds(cloudId, pageId) },
    // Jira evidence is read asApp when verifying, whoever clicked (brief 7.4, 24).
    reverify: (ids, actor) => reverifyClaims(deps, ids, new Date().toISOString(), actor),
    enqueueCheck: async (checkId) => {
      await new Queue({ key: 'check-page' }).push({ body: { checkId } });
    },
  };
}

type Ctx = { accountId?: string; cloudId?: string; extension?: { content?: { id?: string } } };
const actorOf = (c: Ctx) => ({ accountId: c.accountId ?? null });
const pageOf = (c: Ctx): string | null => (c.extension?.content?.id ? String(c.extension.content.id) : null);

/** Wraps a handler so an unexpected error becomes a short message (ids and status only in the log; never page text). */
async function guarded<T>(name: string, f: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await f();
  } catch (e) {
    if (isConsentError(e)) throw e;
    console.error(name, 'failed', describeError(e));
    return { ok: false, error: panelCopy.actionFailed };
  }
}

export function defineByline(resolver: Resolver): void {
  resolver.define('getPanel', ({ context }) =>
    guarded('getPanel', async () => {
      const page = pageOf(context as Ctx);
      return page ? flows.loadPanel(portsFor(), page) : { ok: false as const, error: panelCopy.loadFailed };
    }),
  );

  resolver.define('startCheck', ({ context }) =>
    guarded('startCheck', async () => {
      const page = pageOf(context as Ctx);
      return page ? flows.startCheck(portsFor((context as Ctx).cloudId ?? null), page, actorOf(context as Ctx)) : { ok: false as const, error: panelCopy.loadFailed };
    }),
  );

  resolver.define('getCheck', ({ payload }) => guarded('getCheck', async () => flows.checkStatus(portsFor(), String((payload as { checkId?: string })?.checkId ?? ''))));

  resolver.define('reverify', ({ context }) =>
    guarded('reverify', async () => {
      const page = pageOf(context as Ctx);
      return page ? flows.reverifyPage(portsFor(), page, actorOf(context as Ctx)) : { ok: false as const, error: panelCopy.loadFailed };
    }),
  );

  resolver.define('applyWording', ({ payload, context }) => guarded('applyWording', () => flows.applyWording(portsFor(), (payload as { claimId?: unknown })?.claimId, actorOf(context as Ctx))));
  resolver.define('pinComment', ({ payload, context }) => guarded('pinComment', () => flows.pinComment(portsFor(), (payload as { claimId?: unknown })?.claimId, actorOf(context as Ctx))));
  resolver.define('dismissClaim', ({ payload }) => guarded('dismissClaim', () => flows.dismissClaim(portsFor(), (payload as { claimId?: unknown })?.claimId)));
  resolver.define('restoreClaim', ({ payload }) => guarded('restoreClaim', () => flows.restoreClaim(portsFor(), (payload as { claimId?: unknown })?.claimId)));
  resolver.define('changeEvidenceInit', ({ payload }) => guarded('changeEvidenceInit', () => flows.changeEvidenceInit(portsFor(), (payload as { claimId?: unknown })?.claimId)));
  resolver.define('searchEvidence', ({ payload }) => guarded('searchEvidence', async () => ({ ok: true as const, hits: await flows.searchEvidence(portsFor(), (payload as { query?: unknown })?.query) })));
  resolver.define('saveEvidence', ({ payload, context }) => {
    const p = (payload ?? {}) as { claimId?: unknown } & flows.EvidenceSelection;
    return guarded('saveEvidence', () => flows.saveEvidence(portsFor(), p.claimId, { none: p.none, jira: p.jira, evidenceIds: p.evidenceIds }, actorOf(context as Ctx)));
  });
  resolver.define('sendToLegal', ({ payload, context }) => {
    const p = (payload ?? {}) as { claimId?: unknown; note?: unknown };
    return guarded('sendToLegal', () => flows.sendToLegal(portsFor(), p.claimId, p.note, actorOf(context as Ctx)));
  });
}
