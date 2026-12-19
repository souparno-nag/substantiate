import { randomUUID } from 'crypto';
import * as confluence from '../atlassian/confluence';
import * as jira from '../atlassian/jira';
import { extractWithLlm } from '../atlassian/llm';
import * as bindings from '../data/bindings';
import * as checks from '../data/checks';
import * as claims from '../data/claims';
import * as evidence from '../data/evidence';
import * as events from '../data/events';
import * as library from '../data/library';
import { loadSettings } from '../data/settings';
import type { Deps } from './ports';
import type { TripwireDeps } from './tripwire';

/** The real ports: SQL through src/data, Jira reads through asApp (brief 7.4, 24). */
export const realDeps = (): Deps => ({
  store: {
    getCheck: checks.getCheck,
    markRunning: checks.markRunning,
    finishCheck: checks.finishCheck,
    countAiChecksSince: checks.countAiChecksSince,
    listClaims: claims.listClaims,
    getClaims: claims.getClaims,
    insertClaim: claims.insertClaim,
    refreshClaim: claims.refreshClaim,
    updateVerdict: claims.updateVerdict,
    deleteClaims: claims.deleteClaims,
    listBindingsFor: bindings.listBindingsFor,
    replaceBindings: bindings.replaceBindings,
    deleteBindingsFor: bindings.deleteBindingsFor,
    insertEvent: events.insertEvent,
    listEvidence: evidence.listEvidence,
    listApproved: library.listApproved,
    loadSettings,
  },
  jira: {
    searchCandidates: jira.searchCandidates,
    listEpicSubjects: jira.listEpicSubjects,
    getItems: jira.getItems,
    getProjectVersions: jira.getProjectVersions,
    getVersionsByIds: jira.getVersionsByIds,
  },
  llm: { extract: extractWithLlm },
  newId: randomUUID,
});

/** The tripwire consumer's ports: everything asApp (there is no user), no LLM, no Teamwork Graph. */
export const tripwireDeps = (): TripwireDeps => ({
  ...realDeps(),
  tripwire: {
    claimIdsByRef: bindings.claimIdsByRef,
    touchChecked: claims.touchChecked,
    listNoticeEvents: events.listNoticeEvents,
    pagesWithChanges: events.pagesWithChanges,
    latestDoneCheck: checks.latestDoneCheck,
    setInlineComment: claims.setInlineComment,
  },
  confluence: {
    getPageOwner: confluence.getPageOwner,
    createFooterComment: confluence.createFooterComment,
    getPinnedComment: confluence.getPinnedComment,
    updatePinnedComment: confluence.updatePinnedComment,
  },
});
