import { applyRewrite } from '../engine/apply';
import { flattenAdf } from '../engine/adf';
import { truncateFlat } from '../engine/extract';
import type { Binding, LibraryEntry, RegisterEntry } from '../engine/types';
import { panelCopy } from '../copy/strings';
import type { PageData, PageMeta } from '../atlassian/confluence';
import type { LegalIssue, PickerHit } from '../atlassian/jira';
import type { EventKind, EventRecord } from '../data/events';
import { isConsentError } from '../shared/errors';
import { inlineCommentStorage } from '../shared/comments';
import { legalDescription, legalSummary } from '../shared/legal';
import { buildCard, buildPanel, checkInFlight, parseEvidence } from '../shared/panel';
import type { CardDTO, PanelDTO, Visibility } from '../shared/panel';
import { NONE_BINDING } from '../shared/records';
import type { CheckDoneDetail, CheckRecord, ClaimRecord, StoredFlat } from '../shared/records';
import type { Settings } from '../shared/settings';
import { legalCopy } from '../copy/strings';

// The logic behind the byline resolvers (brief 7.3, 10.6, 11.3). Ports are injected: byline.ts wires the real
// ones (asUser / asApp as brief 7.4 and 24 say), tests use fakes.

export interface FlowPorts {
  now(): string;
  newId(): string;
  store: {
    getClaim(id: string): Promise<ClaimRecord | null>;
    listClaims(contentId: string): Promise<ClaimRecord[]>;
    setState(id: string, state: ClaimRecord['state'], legalIssueKey?: string | null): Promise<void>;
    setInlineComment(id: string, commentId: string | null): Promise<void>;
    setContentVersion(contentId: string, version: number): Promise<void>;
    insertEvent(e: { at: string; kind: EventKind; claimId?: string | null; contentId?: string | null; detail?: Record<string, unknown> | null; actor?: string | null }): Promise<void>;
    latestCheck(contentId: string): Promise<CheckRecord | null>;
    latestDoneCheck(contentId: string): Promise<CheckRecord | null>;
    getCheck(id: string): Promise<CheckRecord | null>;
    insertCheck(c: Pick<CheckRecord, 'id' | 'contentId' | 'contentKind' | 'contentVersion' | 'flatJson' | 'requestedBy' | 'ownerIds' | 'startedAt'>): Promise<void>;
    setCheckVersion(id: string, version: number): Promise<void>;
    checkDoneDetail(contentId: string, checkId: string): Promise<CheckDoneDetail | null>;
    replaceBindings(claimId: string, b: Binding[]): Promise<void>;
    listBindingsFor(ids: string[]): Promise<Map<string, Binding[]>>;
    getEvidenceByIds(ids: string[]): Promise<RegisterEntry[]>;
    listEvidence(): Promise<RegisterEntry[]>;
    getLibraryByIds(ids: string[]): Promise<LibraryEntry[]>;
    getLibraryByLegalKeys(keys: string[]): Promise<LibraryEntry[]>;
    listDecisions(claimId: string): Promise<EventRecord[]>;
    loadSettings(): Promise<Settings>;
  };
  confluence: {
    getPage(pageId: string): Promise<PageData>; // asUser
    getPageMeta(pageId: string): Promise<PageMeta | null>; // asUser; null = not visible
    updatePage(page: { id: string; title: string; version: number }, adf: unknown, message: string): Promise<{ ok: boolean; status: number; version: number | null }>; // asUser
    createPinnedComment(pageId: string, anchor: { anchorText: string; matchIndex: number; matchCount: number }, storageBody: string): Promise<string>; // asApp
    deletePinnedComment(commentId: string): Promise<void>; // asApp
  };
  jira: {
    visibleIssueIds(ids: string[]): Promise<Set<string>>; // asUser
    visibleProjectKeys(keys: string[]): Promise<Set<string>>; // asUser
    visibleVersionIds(ids: string[]): Promise<Set<string>>; // asUser
    searchPicker(query: string, projects: string[]): Promise<PickerHit[]>; // asUser
    createLegalIssue(projectKey: string, summary: string, description: unknown, label: string): Promise<LegalIssue>; // asUser
  };
  /** Teamwork Graph, asUser only. Empty means unknown; it never throws. */
  graph: { pageOwners(pageId: string): Promise<string[]> };
  /** Re-verify claims: Jira read asApp, no LLM. */
  reverify(claimIds: string[], actor: string | null): Promise<unknown>;
  enqueueCheck(checkId: string): Promise<void>;
}

export interface Actor {
  accountId: string | null;
}
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

// ---------------------------------------------------------------------------
// reading
// ---------------------------------------------------------------------------

/** What the viewer is allowed to see of the evidence behind these claims (brief 7.3: re-checked on every load). */
export async function visibilityFor(ports: FlowPorts, claims: ClaimRecord[]): Promise<Visibility> {
  const issues = new Set<string>();
  const projects = new Set<string>();
  for (const c of claims) for (const l of parseEvidence(c.evidenceJson).lines) if (l.ref) (l.ref.kind === 'jira_issue' ? issues : projects).add(l.ref.kind === 'jira_issue' ? l.ref.id : l.ref.projectKey);
  const [issueIds, projectKeys] = await Promise.all([ports.jira.visibleIssueIds([...issues]), ports.jira.visibleProjectKeys([...projects])]);
  return { issueIds, projectKeys };
}

/** The approval each card shows: the library entry a claim is bound to, or the wording legal approved instead. */
async function cardsFor(ports: FlowPorts, claims: ClaimRecord[]): Promise<CardDTO[]> {
  const vis = await visibilityFor(ports, claims);
  const uniq = (x: Array<string | null>) => Array.from(new Set(x.filter((v): v is string => !!v)));
  const bound = uniq(claims.filter((c) => c.state !== 'rejected' && c.state !== 'approved_rewrite').map((c) => c.libraryId));
  const instead = uniq(claims.filter((c) => c.state === 'approved_rewrite').map((c) => c.legalIssueKey));
  const [byId, byKey] = await Promise.all([ports.store.getLibraryByIds(bound), ports.store.getLibraryByLegalKeys(instead)]);
  return claims.map((c) => {
    const rewrite = c.state === 'approved_rewrite';
    const lib = rewrite ? byKey.find((l) => l.legalIssueKey === c.legalIssueKey) : byId.find((l) => l.id === c.libraryId && l.status === 'approved');
    return buildCard(c, vis, lib ? { by: lib.approvedBy ?? null, at: lib.approvedAt ?? null, ...(rewrite ? { wording: lib.canonicalText } : {}) } : null);
  });
}

export async function loadPanel(ports: FlowPorts, pageId: string): Promise<Result<{ panel: PanelDTO }>> {
  const meta = await ports.confluence.getPageMeta(pageId);
  if (!meta) return fail(panelCopy.cantReadPage);
  const [check, claims, settings] = await Promise.all([ports.store.latestCheck(pageId), ports.store.listClaims(pageId), ports.store.loadSettings()]);
  const shown = check && check.status === 'done' ? check : check ? await ports.store.latestDoneCheck(pageId) : null;
  const detail = shown ? await ports.store.checkDoneDetail(pageId, shown.id) : null;
  const inFlight = checkInFlight(check, ports.now());
  const panel = buildPanel({
    pageId,
    pageTitle: meta.title,
    check: inFlight ? check : shown,
    detail,
    pageVersion: meta.version,
    cards: await cardsFor(ports, claims),
    regions: settings.regions,
    canLegal: !!settings.legalProjectKey,
    now: ports.now(),
  });
  return { ok: true, panel };
}

export async function pollCheck(ports: FlowPorts, checkId: string): Promise<{ status: CheckRecord['status']; mode: 'ai' | 'basic' | null; error: string | null } | null> {
  const c = await ports.store.getCheck(checkId);
  if (!c) return null;
  const lost = (c.status === 'queued' || c.status === 'running') && !checkInFlight(c, ports.now());
  return { status: lost ? 'failed' : c.status, mode: c.mode, error: lost ? panelCopy.failedBody : c.error };
}

/** What the panel polls: `ok` like every other resolver answer, so the frontend reads the status at all. */
export async function checkStatus(ports: FlowPorts, checkId: string): Promise<Result<{ status: CheckRecord['status']; mode: 'ai' | 'basic' | null; error: string | null }>> {
  const c = await pollCheck(ports, checkId);
  return c ? { ok: true, ...c } : fail(panelCopy.notFound);
}

// ---------------------------------------------------------------------------
// starting a check (brief 7.3 flow 1; cache rule 10.7)
// ---------------------------------------------------------------------------
const DAY_MS = 24 * 3600 * 1000;
const MAX_FLAT_BYTES = 900 * 1024;

export async function startCheck(ports: FlowPorts, pageId: string, actor: Actor): Promise<Result<{ checkId: string; reverified: boolean }>> {
  const latest = await ports.store.latestCheck(pageId);
  if (latest && checkInFlight(latest, ports.now())) return { ok: true, checkId: latest.id, reverified: false };

  let page: PageData;
  try {
    page = await ports.confluence.getPage(pageId);
  } catch (e) {
    if (isConsentError(e)) throw e;
    return fail(panelCopy.cantReadPage);
  }

  // The same page version was checked within 24 hours: re-verify instead of extracting again. Unless we applied
  // wording since: the check follows our edit's version, but the new sentence has never been read.
  const done = await ports.store.latestDoneCheck(pageId);
  if (done && done.contentVersion === page.version && done.finishedAt && Date.parse(ports.now()) - Date.parse(done.finishedAt) < DAY_MS) {
    const claims = await ports.store.listClaims(pageId);
    if (!claims.some((c) => c.state === 'fixed')) {
      await ports.reverify(claims.map((c) => c.id), actor.accountId);
      return { ok: true, checkId: done.id, reverified: true };
    }
  }

  const settings = await ports.store.loadSettings();
  const { flat, truncated } = truncateFlat(flattenAdf(page.adf), settings.maxPageChars);
  const stored: StoredFlat = { title: page.title, flat, truncatedAt: truncated ? settings.maxPageChars : null };
  const json = JSON.stringify(stored);
  if (json.length > MAX_FLAT_BYTES) return fail(panelCopy.pageTooLarge);

  const owners = await ports.graph.pageOwners(pageId);
  const checkId = ports.newId();
  await ports.store.insertCheck({
    id: checkId,
    contentId: pageId,
    contentKind: 'page',
    contentVersion: page.version,
    flatJson: json,
    requestedBy: actor.accountId,
    ownerIds: owners.join(',') || page.ownerId,
    startedAt: ports.now(),
  });
  await ports.enqueueCheck(checkId);
  return { ok: true, checkId, reverified: false };
}

export async function reverifyPage(ports: FlowPorts, pageId: string, actor: Actor): Promise<Result> {
  if (!(await ports.confluence.getPageMeta(pageId))) return fail(panelCopy.cantReadPage);
  const claims = await ports.store.listClaims(pageId);
  await ports.reverify(claims.map((c) => c.id), actor.accountId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// acting on one claim. The claim's page must be visible to the user (ids come from the browser).
// ---------------------------------------------------------------------------
async function claimWithAccess(ports: FlowPorts, claimId: unknown): Promise<{ claim: ClaimRecord; meta: PageMeta } | { error: string }> {
  if (typeof claimId !== 'string' || !claimId) return { error: panelCopy.notFound };
  const claim = await ports.store.getClaim(claimId);
  if (!claim) return { error: panelCopy.notFound };
  const meta = await ports.confluence.getPageMeta(claim.contentId);
  return meta ? { claim, meta } : { error: panelCopy.cantReadPage };
}
async function cardOf(ports: FlowPorts, claim: ClaimRecord): Promise<CardDTO> {
  return (await cardsFor(ports, [claim]))[0];
}

/** After our own edit or comment, the check follows the page's new version so it isn't reported as "page changed". */
async function followVersion(ports: FlowPorts, pageId: string, expectedBefore: number | null, version: number | null): Promise<void> {
  if (version === null || expectedBefore === null) return;
  const check = await ports.store.latestDoneCheck(pageId);
  if (!check || check.contentVersion !== expectedBefore) return; // the page had already moved on: leave it flagged
  await ports.store.setCheckVersion(check.id, version);
  await ports.store.setContentVersion(pageId, version);
}

export async function applyWording(ports: FlowPorts, claimId: unknown, actor: Actor): Promise<Result> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const { claim } = got;
  const card = await cardOf(ports, claim);
  const wording = card.rewrite;
  if (!card.canApply || !wording) return fail(panelCopy.applyCannot);

  const attempt = async (): Promise<Result<{ version: number }>> => {
    const page = await ports.confluence.getPage(claim.contentId);
    const next = applyRewrite(page.adf, claim.claimText, claim.matchIndex ?? 0, wording);
    if (!next) return fail(flattenAdf(page.adf).text.includes(claim.claimText) ? panelCopy.applyCannot : panelCopy.applyChanged);
    const res = await ports.confluence.updatePage({ id: page.id, title: page.title, version: page.version }, next, panelCopy.versionMessage);
    if (res.ok) return { ok: true, version: res.version ?? page.version + 1 };
    return fail(res.status === 409 ? 'conflict' : panelCopy.applyFailed);
  };
  let r: Result<{ version: number }>;
  try {
    r = await attempt();
    if (!r.ok && r.error === 'conflict') r = await attempt(); // refetch and retry once (brief 10.6)
  } catch {
    return fail(panelCopy.applyFailed);
  }
  if (!r.ok) return fail(r.error === 'conflict' ? panelCopy.applyChanged : r.error);

  const check = await ports.store.latestDoneCheck(claim.contentId);
  await followVersion(ports, claim.contentId, check?.contentVersion ?? null, r.version);
  if (claim.inlineCommentId && claim.inlineCommentId !== 'failed') {
    try {
      await ports.confluence.deletePinnedComment(claim.inlineCommentId);
    } catch {
      /* the comment may already be gone */
    }
  }
  await ports.store.setInlineComment(claim.id, null);
  await ports.store.setState(claim.id, 'fixed');
  await ports.store.insertEvent({ at: ports.now(), kind: 'rewrite_applied', claimId: claim.id, contentId: claim.contentId, detail: { claim: claim.claimText, rewrite: wording }, actor: actor.accountId });
  await ports.reverify([claim.id], actor.accountId);
  return { ok: true };
}

export async function pinComment(ports: FlowPorts, claimId: unknown, actor: Actor): Promise<Result> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const { claim, meta } = got;
  const card = await cardOf(ports, claim);
  if (!claim.anchorText || claim.matchCount === null || claim.matchIndex === null) return fail(panelCopy.pinNoAnchor);
  if (!card.canPin) return fail(claim.inlineCommentId === 'failed' ? panelCopy.pinFailed : panelCopy.actionFailed);

  const check = await ports.store.latestDoneCheck(claim.contentId);
  const before = meta.version;
  const id = await ports.confluence.createPinnedComment(
    claim.contentId,
    { anchorText: claim.anchorText, matchIndex: claim.matchIndex, matchCount: claim.matchCount },
    inlineCommentStorage(card.verdictLabel, card.reason, card.rewrite),
  );
  await ports.store.setInlineComment(claim.id, id);
  if (id === 'failed') return fail(panelCopy.pinFailed);
  await ports.store.insertEvent({ at: ports.now(), kind: 'comment_posted', claimId: claim.id, contentId: claim.contentId, detail: { claim: claim.claimText }, actor: actor.accountId });
  // Pinning may add a page version; if the page was unchanged before, follow it.
  if (check && check.contentVersion === before) {
    const after = await ports.confluence.getPageMeta(claim.contentId);
    if (after) await followVersion(ports, claim.contentId, before, after.version);
  }
  return { ok: true };
}

export async function dismissClaim(ports: FlowPorts, claimId: unknown): Promise<Result> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  await ports.store.setState(got.claim.id, 'dismissed');
  return { ok: true };
}
export async function restoreClaim(ports: FlowPorts, claimId: unknown): Promise<Result> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const { claim } = got;
  if (claim.state !== 'dismissed') return { ok: true };
  if (!claim.legalIssueKey) {
    await ports.store.setState(claim.id, 'open');
    return { ok: true };
  }
  // Back to where legal had it, not to open: an open claim with a work item could never be decided or sent again.
  const decision = (await ports.store.listDecisions(claim.id)).find((e) => e.detail?.issue === claim.legalIssueKey);
  if (!decision) await ports.store.setState(claim.id, 'with_legal');
  else if (decision.kind === 'rejected') await ports.store.setState(claim.id, 'rejected');
  else if (!(await ports.store.getLibraryByLegalKeys([claim.legalIssueKey])).length) await ports.store.setState(claim.id, 'open', null); // since retired
  else await ports.store.setState(claim.id, decision.detail?.as === 'suggested' ? 'approved_rewrite' : 'approved');
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Change evidence (picker asUser, verify after saving asApp; brief 24)
// ---------------------------------------------------------------------------
export interface EvidenceChoices {
  register: Array<{ id: string; title: string; kind: string; subject: string | null }>;
  current: { none: boolean; evidenceIds: string[]; jira: Array<{ kind: 'issue' | 'version'; id: string; label: string }> };
}
export async function changeEvidenceInit(ports: FlowPorts, claimId: unknown): Promise<Result<EvidenceChoices>> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const bindings = (await ports.store.listBindingsFor([got.claim.id])).get(got.claim.id) ?? [];
  const lines = parseEvidence(got.claim.evidenceJson).lines;
  const mine = bindings.filter((b) => b.source === 'user');
  const label = (kind: 'jira_issue' | 'jira_version', id: string) => lines.find((l) => l.ref?.kind === kind && l.ref.id === id)?.label ?? id;
  return {
    ok: true,
    register: (await ports.store.listEvidence()).map((e) => ({ id: e.id, title: e.title, kind: e.kind, subject: e.subject })),
    current: {
      none: mine.some((b) => b.refKind === NONE_BINDING.refKind && b.refId === NONE_BINDING.refId),
      evidenceIds: mine.filter((b) => b.refKind === 'evidence' && b.refId !== NONE_BINDING.refId).map((b) => b.refId),
      jira: mine
        .filter((b) => b.refKind === 'jira_issue' || b.refKind === 'jira_version')
        .map((b) => ({ kind: b.refKind === 'jira_issue' ? ('issue' as const) : ('version' as const), id: b.refId, label: label(b.refKind as 'jira_issue' | 'jira_version', b.refId) })),
    },
  };
}

export async function searchEvidence(ports: FlowPorts, query: unknown): Promise<PickerHit[]> {
  const q = typeof query === 'string' ? query.trim().slice(0, 100) : '';
  if (q.length < 2) return [];
  return ports.jira.searchPicker(q, (await ports.store.loadSettings()).evidenceProjects);
}

export interface EvidenceSelection {
  none?: boolean;
  jira?: Array<{ kind: 'issue' | 'version'; id: string }>;
  evidenceIds?: string[];
}
export async function saveEvidence(ports: FlowPorts, claimId: unknown, sel: EvidenceSelection, actor: Actor): Promise<Result<{ card: CardDTO | null }>> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const { claim } = got;

  let bindings: Binding[];
  if (sel.none) bindings = [{ ...NONE_BINDING, source: 'user' }];
  else {
    const issues = Array.from(new Set((sel.jira ?? []).filter((j) => j.kind === 'issue').map((j) => String(j.id))));
    const versions = Array.from(new Set((sel.jira ?? []).filter((j) => j.kind === 'version').map((j) => String(j.id))));
    const evidenceIds = Array.from(new Set((sel.evidenceIds ?? []).map(String)));
    if (!issues.length && !versions.length && !evidenceIds.length) return fail(panelCopy.pickSomething);
    // People can only bind what they can see.
    const [vi, vv, known] = await Promise.all([ports.jira.visibleIssueIds(issues), ports.jira.visibleVersionIds(versions), ports.store.getEvidenceByIds(evidenceIds)]);
    if (issues.some((i) => !vi.has(i)) || versions.some((v) => !vv.has(v)) || known.length !== evidenceIds.length) return fail(panelCopy.actionFailed);
    bindings = [
      ...issues.map((id): Binding => ({ refKind: 'jira_issue', refId: id, source: 'user' })),
      ...versions.map((id): Binding => ({ refKind: 'jira_version', refId: id, source: 'user' })),
      ...evidenceIds.map((id): Binding => ({ refKind: 'evidence', refId: id, source: 'user' })),
    ];
  }
  await ports.store.replaceBindings(claim.id, bindings);
  await ports.store.insertEvent({ at: ports.now(), kind: 'evidence_changed', claimId: claim.id, contentId: claim.contentId, detail: { claim: claim.claimText, none: !!sel.none, count: bindings.length }, actor: actor.accountId });
  await ports.reverify([claim.id], actor.accountId);
  const fresh = await ports.store.getClaim(claim.id);
  return { ok: true, card: fresh ? await cardOf(ports, fresh) : null };
}

// ---------------------------------------------------------------------------
// Send to legal (brief 7.3 flow 5): the work item is created as the user; approval happens later (M5).
// ---------------------------------------------------------------------------
export async function sendToLegal(ports: FlowPorts, claimId: unknown, note: unknown, actor: Actor): Promise<Result<{ issueKey: string }>> {
  const got = await claimWithAccess(ports, claimId);
  if ('error' in got) return fail(got.error);
  const { claim, meta } = got;
  if (claim.legalIssueKey || claim.state === 'with_legal') return fail(panelCopy.legalAlready(claim.legalIssueKey ?? ''));
  const settings = await ports.store.loadSettings();
  if (!settings.legalProjectKey) return fail(panelCopy.legalNoProject);
  const text = typeof note === 'string' ? note.trim() : '';
  if (text.length > 1000) return fail(panelCopy.noteTooLong);

  const card = await cardOf(ports, claim);
  let issue: LegalIssue;
  try {
    issue = await ports.jira.createLegalIssue(
      settings.legalProjectKey,
      legalSummary(claim.claimText),
      legalDescription({ card, pageTitle: meta.title, pageUrl: meta.url, note: text || null }),
      legalCopy.label,
    );
  } catch {
    return fail(panelCopy.legalFailed);
  }
  await ports.store.setState(claim.id, 'with_legal', issue.key);
  await ports.store.insertEvent({ at: ports.now(), kind: 'sent_to_legal', claimId: claim.id, contentId: claim.contentId, detail: { claim: claim.claimText, issue: issue.key }, actor: actor.accountId });
  return { ok: true, issueKey: issue.key };
}
