import { randomUUID } from 'crypto';
import * as jira from '../atlassian/jira';
import { actionCopy } from '../copy/strings';
import { insertCheck } from '../data/checks';
import { realDeps } from '../jobs/wiring';
import { portsFor as pagePorts } from '../resolvers/byline';
import { portsFor as ledgerPorts } from '../resolvers/ledger';
import type { Actor } from '../resolvers/flows';
import { toJson } from '../shared/actionResult';
import type { ActionResult } from '../shared/actionResult';
import { describeError, isConsentError } from '../shared/errors';
import { claimsAtRisk } from './atRisk';
import { checkText } from './checkText';
import { findEvidence } from './findEvidence';
import { getPageClaims } from './getPageClaims';
import { listApprovedClaims } from './listApproved';
import { sendClaimToLegal } from './sendToLegal';

// Handlers for the six actions, shared by Claims Counsel, the skill and rovo:mcp (brief 12.2). Inputs come from a
// model and are validated; the user always comes from the invocation context, never from an input.

type Inputs = Partial<Record<'text' | 'regions' | 'pageId' | 'query' | 'topic' | 'limit' | 'claimId' | 'note', unknown>>;
type Payload = Inputs & { context?: { confluence?: { contentId?: unknown } } };
type Context = { accountId?: string; principal?: { accountId?: string } };

const action =
  (name: string, run: (payload: Payload, actor: Actor) => Promise<ActionResult>) =>
  async (payload?: Payload, context?: Context): Promise<string> => {
    try {
      const r = await run(payload ?? {}, { accountId: context?.accountId ?? context?.principal?.accountId ?? null });
      console.log('action', name, r.claims?.length ?? r.evidence?.length ?? 0, r.mode ?? ''); // counts only, never text
      return toJson(r);
    } catch (e) {
      if (isConsentError(e)) throw e;
      console.error('action', name, 'failed', describeError(e));
      return toJson({ summary: actionCopy.failed });
    }
  };

const now = () => new Date().toISOString();

export const actCheckText = action('check-text-claims', (p, actor) => {
  const { store, llm } = realDeps();
  return checkText({ now, newId: randomUUID, store: { ...store, insertCheck }, jira: jira.readsAsUser, llm }, p, actor);
});
export const actGetPageClaims = action('get-page-claims', (p) => getPageClaims(pagePorts(), p, p.context?.confluence?.contentId));
export const actFindEvidence = action('find-evidence', (p) =>
  findEvidence({ now, store: realDeps().store, jira: { ...jira.readsAsUser, searchVersions: jira.searchVersions } }, p),
);
export const actListApproved = action('list-approved-claims', (p) => listApprovedClaims(ledgerPorts(), p));
export const actClaimsAtRisk = action('claims-at-risk', (p) => claimsAtRisk(ledgerPorts(), p));
export const actSendToLegal = action('send-claim-to-legal', (p, actor) => sendClaimToLegal(pagePorts(), p, actor));
