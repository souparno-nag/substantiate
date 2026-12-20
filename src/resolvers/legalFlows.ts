import { panelCopy, reviewCopy } from '../copy/strings';
import type { PageMeta, PageTitle } from '../atlassian/confluence';
import type { NewApproval } from '../data/library';
import type { EventKind } from '../data/events';
import type { Binding, LibraryEntry } from '../engine/types';
import { commentDoc, decisionComment, libraryBindings, wordingType } from '../shared/legal';
import type { Decision } from '../shared/legal';
import { buildCard, parseEvidence } from '../shared/panel';
import type { CardDTO, Visibility } from '../shared/panel';
import type { ClaimRecord, ClaimState } from '../shared/records';
import type { Actor, Result } from './flows';

// The legal loop (brief 7.3 flow 5, 11.6), decided in the Library tab. Every Jira write runs as the reviewer, and
// the comment comes first: whoever may not comment on the work item changes nothing. Self-approval is allowed; the
// library shows who approved.

export interface LegalPorts {
  now(): string;
  newId(): string;
  store: {
    listWithLegal(): Promise<ClaimRecord[]>;
    getClaim(id: string): Promise<ClaimRecord | null>;
    decideClaim(id: string, state: ClaimState, libraryId: string | null): Promise<boolean>;
    setState(id: string, state: ClaimState): Promise<void>;
    reopenClaim(id: string): Promise<void>;
    listBindingsFor(ids: string[]): Promise<Map<string, Binding[]>>;
    replaceBindings(claimId: string, b: Binding[]): Promise<void>;
    insertApproval(a: NewApproval): Promise<void>;
    getLibraryByIds(ids: string[]): Promise<LibraryEntry[]>;
    retireApproval(id: string): Promise<boolean>;
    claimsApprovedBy(entry: LibraryEntry): Promise<ClaimRecord[]>;
    insertEvent(e: { at: string; kind: EventKind; claimId?: string | null; contentId?: string | null; detail?: Record<string, unknown> | null; actor?: string | null }): Promise<void>;
  };
  confluence: {
    getPageMeta(pageId: string): Promise<PageMeta | null>; // asUser; null = not visible
    getPageTitles(ids: string[]): Promise<Map<string, PageTitle>>; // asUser
  };
  jira: {
    visibleIssueIds(ids: string[]): Promise<Set<string>>;
    visibleProjectKeys(keys: string[]): Promise<Set<string>>;
    issueUrls(keys: string[]): Promise<Map<string, string>>; // asUser
    addComment(issueKey: string, adf: unknown): Promise<void>; // asUser; throws
    moveToDone(issueKey: string): Promise<boolean>; // asUser; false when there is no way there
  };
  reverify(claimIds: string[], actor: string | null): Promise<unknown>;
}

export interface LegalRow {
  card: CardDTO;
  page: { title: string; url: string | null };
  issueKey: string;
  issueUrl: string | null;
}

async function cards(ports: LegalPorts, claims: ClaimRecord[]): Promise<CardDTO[]> {
  const issues = new Set<string>();
  const projects = new Set<string>();
  for (const c of claims) for (const l of parseEvidence(c.evidenceJson).lines) if (l.ref) (l.ref.kind === 'jira_issue' ? issues : projects).add(l.ref.kind === 'jira_issue' ? l.ref.id : l.ref.projectKey);
  const [issueIds, projectKeys] = await Promise.all([ports.jira.visibleIssueIds([...issues]), ports.jira.visibleProjectKeys([...projects])]);
  const vis: Visibility = { issueIds, projectKeys };
  return claims.map((c) => buildCard(c, vis));
}

/** Claims waiting for legal, on pages the viewer can see, masked as in the panel. */
export async function legalQueue(ports: LegalPorts): Promise<LegalRow[]> {
  const claims = await ports.store.listWithLegal();
  const titles = await ports.confluence.getPageTitles(Array.from(new Set(claims.map((c) => c.contentId))));
  const visible = claims.filter((c) => titles.has(c.contentId) && c.legalIssueKey);
  const [built, urls] = await Promise.all([cards(ports, visible), ports.jira.issueUrls(visible.map((c) => c.legalIssueKey!))]);
  return visible.map((c, i) => ({
    card: built[i],
    page: { title: titles.get(c.contentId)!.title, url: titles.get(c.contentId)!.url },
    issueKey: c.legalIssueKey!,
    issueUrl: urls.get(c.legalIssueKey!) ?? null,
  }));
}

export interface DecisionInput {
  claimId?: unknown;
  decision?: unknown;
  note?: unknown;
  /** What the reviewer had on screen: a changed claim is not decided blind. */
  seenVerdict?: unknown;
  seenWording?: unknown;
}
const DECISIONS: readonly Decision[] = ['written', 'suggested', 'reject'];
const STATES: Record<Decision, ClaimState> = { written: 'approved', suggested: 'approved_rewrite', reject: 'rejected' };

export async function decide(ports: LegalPorts, input: DecisionInput, actor: Actor): Promise<Result<{ message: string }>> {
  const fail = (error: string) => ({ ok: false as const, error });
  const decision = DECISIONS.find((d) => d === input.decision);
  const claim = typeof input.claimId === 'string' && input.claimId ? await ports.store.getClaim(input.claimId) : null;
  if (!decision || !claim || claim.state !== 'with_legal' || !claim.legalIssueKey) return fail(reviewCopy.notWaiting);
  if (!(await ports.confluence.getPageMeta(claim.contentId))) return fail(panelCopy.cantReadPage);
  const [card] = await cards(ports, [claim]);
  if (input.seenVerdict !== claim.verdict || (decision === 'suggested' && (!card.rewrite || input.seenWording !== card.rewrite))) return fail(reviewCopy.changed);
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (note.length > 1000) return fail(panelCopy.noteTooLong);
  const key = claim.legalIssueKey;
  const wording = decision === 'suggested' ? card.rewrite : null;

  try {
    await ports.jira.addComment(key, decisionComment(decision, claim.claimText, wording, note || null));
  } catch {
    return fail(reviewCopy.cannotComment(key));
  }

  const libraryId = decision === 'written' ? ports.newId() : null;
  if (!(await ports.store.decideClaim(claim.id, STATES[decision], libraryId))) return fail(reviewCopy.notWaiting);
  const at = ports.now();
  const bindings = (await ports.store.listBindingsFor([claim.id])).get(claim.id) ?? [];
  if (decision !== 'reject') {
    try {
      await ports.store.insertApproval({
        id: libraryId ?? ports.newId(),
        canonicalText: wording ?? claim.claimText,
        claimType: wording ? wordingType(wording, at.slice(0, 10), claim.claimType) : claim.claimType,
        subject: claim.subject,
        bindings: libraryBindings(bindings),
        approvedBy: actor.accountId,
        approvedAt: at,
        legalIssueKey: key,
        notes: note || null,
      });
    } catch (e) {
      await ports.store.setState(claim.id, 'with_legal'); // no approval without its library entry: let it be retried
      throw e;
    }
  }
  if (libraryId) await ports.store.replaceBindings(claim.id, [...bindings.filter((b) => b.refKind !== 'library'), { refKind: 'library', refId: libraryId, source: 'library' }]);
  await ports.store.insertEvent({
    at,
    kind: decision === 'reject' ? 'rejected' : 'approved',
    claimId: claim.id,
    contentId: claim.contentId,
    detail: { claim: claim.claimText, issue: key, ...(decision === 'reject' ? {} : { as: decision, wording: wording ?? claim.claimText }) },
    actor: actor.accountId,
  });
  if (libraryId) await ports.reverify([claim.id], actor.accountId); // adds the library evidence line

  if (decision === 'reject') return { ok: true, message: reviewCopy.rejected(key) };
  const moved = await ports.jira.moveToDone(key).catch(() => false);
  const said = decision === 'written' ? reviewCopy.approved(key) : reviewCopy.approvedSuggested(key);
  return { ok: true, message: moved ? said : `${said} ${reviewCopy.notMoved(key)}` };
}

/**
 * Retires approved wording (brief 24). The same permission check as approving. Claims approved with it go back to
 * open, so they can be sent again; evidence they got through the library stays, as ordinary bindings.
 */
export async function retire(ports: LegalPorts, libraryId: unknown, actor: Actor): Promise<Result<{ message: string }>> {
  const fail = (error: string) => ({ ok: false as const, error });
  const [entry] = typeof libraryId === 'string' && libraryId ? await ports.store.getLibraryByIds([libraryId]) : [];
  if (!entry || entry.status !== 'approved') return fail(reviewCopy.notApproved);
  if (entry.legalIssueKey) {
    try {
      await ports.jira.addComment(entry.legalIssueKey, commentDoc(reviewCopy.commentRetired(entry.canonicalText)));
    } catch {
      return fail(reviewCopy.cannotComment(entry.legalIssueKey));
    }
  }
  if (!(await ports.store.retireApproval(entry.id))) return fail(reviewCopy.notApproved);

  const claims = await ports.store.claimsApprovedBy(entry);
  const bindings = await ports.store.listBindingsFor(claims.map((c) => c.id));
  let reopened = 0;
  for (const c of claims) {
    const kept = (bindings.get(c.id) ?? [])
      .filter((b) => !(b.refKind === 'library' && b.refId === entry.id))
      .map((b): Binding => (b.source === 'library' ? { ...b, source: 'auto' } : b));
    await ports.store.replaceBindings(c.id, kept);
    if (c.state === 'approved' || c.state === 'approved_rewrite') {
      await ports.store.reopenClaim(c.id);
      reopened++;
    }
  }
  await ports.store.insertEvent({ at: ports.now(), kind: 'retired', detail: { wording: entry.canonicalText }, actor: actor.accountId });
  if (claims.length) await ports.reverify(claims.map((c) => c.id), actor.accountId);
  return { ok: true, message: reviewCopy.retired(reopened) };
}
