import { claimTypeLabels, ledgerCopy, panelCopy, verdictLabels } from '../copy/strings';
import type { PageTitle } from '../atlassian/confluence';
import type { ProjectChoice } from '../atlassian/jira';
import type { EventKind, EventRecord } from '../data/events';
import type { NewEvidence, StoredEvidenceEntry } from '../data/evidence';
import { bindClaim } from '../engine/bind';
import type { Binding, ClaimType, LibraryEntry, RefKind, Verdict } from '../engine/types';
import { claimFromRecord, sameBindings } from '../jobs/evidence';
import { groupOf, verdictMeta } from '../engine/verdict';
import type { VerdictGroup } from '../engine/verdict';
import { ownersOf } from '../shared/footer';
import { buildCard, parseEvidence } from '../shared/panel';
import type { CardDTO, Visibility } from '../shared/panel';
import type { ClaimRecord, ClaimState } from '../shared/records';
import { sweepJobs } from '../shared/tripwire';
import type { TripwireJob } from '../shared/tripwire';
import type { SettingChange, Settings } from '../shared/settings';
import { diffSettings, settingsToRows, validateSettings } from '../shared/settings';
import { validateEvidence } from '../shared/evidenceForm';
import type { EvidenceForm } from '../shared/evidenceForm';
import type { Actor, Result } from './flows';

// The logic behind the ledger resolvers (brief 11.5). Ports are injected: ledger.ts wires the real ones.

export interface LedgerPorts {
  now(): string;
  store: {
    listAtRisk(limit: number): Promise<ClaimRecord[]>;
    listTripwireClaimIds(): Promise<string[]>;
    getCheckOwners(ids: string[]): Promise<Map<string, string | null>>;
    getCheckTimes(ids: string[]): Promise<Map<string, string | null>>;
    listLibrary(): Promise<LibraryEntry[]>;
    listClaimsByLibraryIds(ids: string[]): Promise<ClaimRecord[]>;
    listEvidence(): Promise<StoredEvidenceEntry[]>;
    insertEvidence(e: NewEvidence, nowIso: string): Promise<string>;
    updateEvidence(id: string, e: NewEvidence, nowIso: string): Promise<boolean>;
    deleteEvidence(id: string): Promise<boolean>;
    claimIdsByRef(kind: RefKind, id: string): Promise<string[]>;
    listClaimsForRematch(): Promise<ClaimRecord[]>;
    listBindingsFor(ids: string[]): Promise<Map<string, Binding[]>>;
    replaceBindings(claimId: string, b: Binding[]): Promise<void>;
    listEvents(limit: number): Promise<EventRecord[]>;
    insertEvent(e: { at: string; kind: EventKind; claimId?: string | null; contentId?: string | null; detail?: Record<string, unknown> | null; actor?: string | null }): Promise<void>;
    loadSettings(): Promise<Settings>;
    saveSettings(rows: Record<string, string>): Promise<void>;
  };
  confluence: { getPageTitles(ids: string[]): Promise<Map<string, PageTitle>> }; // asUser: unseen pages are absent
  jira: {
    visibleIssueIds(ids: string[]): Promise<Set<string>>;
    visibleProjectKeys(keys: string[]): Promise<Set<string>>;
    listAllProjects(): Promise<ProjectChoice[]>;
  };
  reverify(claimIds: string[], actor: string | null): Promise<unknown>;
  enqueueTripwires(jobs: TripwireJob[]): Promise<void>;
}

const uniq = (x: string[]) => Array.from(new Set(x));

async function visibility(ports: LedgerPorts, claims: ClaimRecord[]): Promise<Visibility> {
  const issues: string[] = [];
  const projects: string[] = [];
  for (const c of claims) for (const l of parseEvidence(c.evidenceJson).lines) if (l.ref) (l.ref.kind === 'jira_issue' ? issues : projects).push(l.ref.kind === 'jira_issue' ? l.ref.id : l.ref.projectKey);
  const [issueIds, projectKeys] = await Promise.all([ports.jira.visibleIssueIds(uniq(issues)), ports.jira.visibleProjectKeys(uniq(projects))]);
  return { issueIds, projectKeys };
}

// ---------- At risk ----------
export interface AtRiskRow {
  id: string;
  claimText: string;
  verdictLabel: string;
  lozenge: 'success' | 'moved' | 'removed';
  icon: string;
  group: VerdictGroup;
  state: ClaimState;
  legalIssueKey: string | null;
  page: { id: string; title: string; url: string | null };
  ownerId: string | null;
  /** Every owner on file for the page's check; `ownerId` is the first. */
  ownerIds: string[];
  changedAt: string;
  evidence: string;
}
const RANK: Record<VerdictGroup, number> = { not_supported: 0, attention: 1, ok: 2 };

export interface RiskClaim {
  claim: ClaimRecord;
  card: CardDTO;
  page: PageTitle;
  ownerIds: string | null;
  changedAt: string;
}
/** Claims at risk on pages the viewer can see, masked like the panel. Shared by the At risk tab and the Rovo action. */
export async function riskClaims(ports: LedgerPorts): Promise<RiskClaim[]> {
  const claims = await ports.store.listAtRisk(200);
  const titles = await ports.confluence.getPageTitles(uniq(claims.map((c) => c.contentId)));
  const visible = claims.filter((c) => titles.has(c.contentId));
  const checkIds = uniq(visible.map((c) => c.checkId));
  const [vis, owners, times] = await Promise.all([visibility(ports, visible), ports.store.getCheckOwners(checkIds), ports.store.getCheckTimes(checkIds)]);
  return visible.map((c) => ({
    claim: c,
    card: buildCard(c, vis),
    page: titles.get(c.contentId)!,
    ownerIds: owners.get(c.checkId) ?? null,
    // Not `checkedAt`: background re-checks move it even when nothing changed.
    changedAt: c.verdictChangedAt ?? times.get(c.checkId) ?? c.checkedAt,
  }));
}

export async function atRisk(ports: LedgerPorts): Promise<{ rows: AtRiskRow[]; now: string }> {
  const rows = (await riskClaims(ports)).map(({ claim: c, card, page, ownerIds, changedAt }): AtRiskRow => {
    const first = card.lines[0];
    return {
      id: c.id,
      claimText: c.claimText,
      verdictLabel: card.verdictLabel,
      lozenge: card.lozenge,
      icon: card.icon,
      group: card.group,
      state: c.state,
      legalIssueKey: c.legalIssueKey,
      page: { id: page.id, title: page.title, url: page.url },
      ownerId: ownersOf(ownerIds, null)[0] ?? null,
      ownerIds: ownersOf(ownerIds, null),
      changedAt,
      evidence: !first ? ledgerCopy.noEvidenceShort : first.hidden ? panelCopy.hiddenEvidence : first.value ? `${first.label}: ${first.value}` : first.label,
    };
  });
  rows.sort((a, b) => RANK[a.group] - RANK[b.group] || b.changedAt.localeCompare(a.changedAt) || a.id.localeCompare(b.id));
  return { rows, now: ports.now() };
}

/** "Run tripwires now": the scheduled sweep's work, on demand. The re-check itself runs on the queue (asApp). */
export async function runTripwires(ports: LedgerPorts, actor: Actor): Promise<{ claims: number }> {
  const ids = await ports.store.listTripwireClaimIds();
  await ports.enqueueTripwires(sweepJobs(ids, 'manual', actor.accountId));
  return { claims: ids.length };
}

// ---------- Library ----------
export interface LibraryRow {
  id: string;
  wording: string;
  type: ClaimType;
  typeLabel: string;
  evidence: string;
  /** The parts of `evidence`. */
  registerTitles: string[];
  jiraItems: number;
  approvedBy: string | null;
  approvedAt: string | null;
  status: 'supported' | 'changed' | 'unused' | 'retired';
}
export async function libraryRows(ports: LedgerPorts): Promise<LibraryRow[]> {
  const entries = await ports.store.listLibrary();
  if (!entries.length) return [];
  const [claims, register] = await Promise.all([ports.store.listClaimsByLibraryIds(entries.map((e) => e.id)), ports.store.listEvidence()]);
  const titles = new Map(register.map((r) => [r.id, r.title]));
  return entries.map((e): LibraryRow => {
    const linked = claims.filter((c) => c.libraryId === e.id && c.state !== 'dismissed' && c.state !== 'fixed');
    const named = e.bindings.filter((b) => b.refKind === 'evidence').map((b) => titles.get(b.refId)).filter((t): t is string => !!t);
    const jiraCount = e.bindings.filter((b) => b.refKind === 'jira_issue').length;
    const status: LibraryRow['status'] =
      e.status === 'retired' ? 'retired' : !linked.length ? 'unused' : linked.every((c) => groupOf(c.verdict) === 'ok') ? 'supported' : 'changed';
    return {
      id: e.id,
      wording: e.canonicalText,
      type: e.claimType,
      typeLabel: claimTypeLabels[e.claimType],
      evidence: [...named, ...(jiraCount ? [ledgerCopy.jiraRefs(jiraCount)] : [])].join(', ') || ledgerCopy.noEvidenceShort,
      registerTitles: named,
      jiraItems: jiraCount,
      approvedBy: e.approvedBy ?? null,
      approvedAt: e.approvedAt ?? null,
      status,
    };
  });
}

// ---------- Evidence register ----------
/**
 * After a register edit, matches the register again for every claim where nobody picked the evidence, so a new
 * entry reaches claims that had none. Claims with a user choice (including "None") or bound through the library
 * (brief 9.3) keep their bindings, and Jira bindings are never touched. Returns the ids that changed.
 */
async function rematchRegister(ports: LedgerPorts): Promise<string[]> {
  const [claims, register] = await Promise.all([ports.store.listClaimsForRematch(), ports.store.listEvidence()]);
  const changed: string[] = [];
  for (let i = 0; i < claims.length; i += 200) {
    const chunk = claims.slice(i, i + 200);
    const bindings = await ports.store.listBindingsFor(chunk.map((c) => c.id));
    for (const c of chunk) {
      const current = bindings.get(c.id) ?? [];
      if (current.some((b) => b.source !== 'auto')) continue;
      const matched = bindClaim(claimFromRecord(c), { register }).bindings.filter((b) => b.refKind === 'evidence');
      const next = [...current.filter((b) => b.refKind !== 'evidence'), ...matched];
      if (sameBindings(current, next)) continue;
      await ports.store.replaceBindings(c.id, next);
      changed.push(c.id);
    }
  }
  return changed;
}

export async function saveRegisterEntry(ports: LedgerPorts, id: string | null, form: Partial<EvidenceForm>, actor: Actor): Promise<Result<{ id: string; rechecked: number }> | { ok: false; error: string; fieldErrors: Partial<Record<keyof EvidenceForm, string>> }> {
  const v = validateEvidence(form);
  if (!v.ok) return { ok: false, error: ledgerCopy.fixErrors, fieldErrors: v.errors };
  const now = ports.now();
  let entryId = id;
  if (entryId) {
    if (!(await ports.store.listEvidence()).some((e) => e.id === entryId)) return { ok: false, error: ledgerCopy.notFound };
    await ports.store.updateEvidence(entryId, v.value, now);
  } else {
    entryId = await ports.store.insertEvidence({ ...v.value, ownerAccountId: actor.accountId }, now);
  }
  await ports.store.insertEvent({ at: now, kind: 'evidence_changed', detail: { title: v.value.title, change: id ? 'updated' : 'added' }, actor: actor.accountId });
  // Re-verify what the edit reaches: claims whose register match changed, and (reverse index, brief 10.5)
  // claims already bound to this entry.
  const rebound = await rematchRegister(ports);
  const affected = uniq([...rebound, ...(await ports.store.claimIdsByRef('evidence', entryId))]);
  if (affected.length) await ports.reverify(affected, actor.accountId);
  return { ok: true, id: entryId, rechecked: affected.length };
}

/**
 * Removes an entry. Claims that used it are re-verified: automatic bindings to it go away, a binding a person
 * picked stays (and now finds nothing), and library bindings are left as they are.
 */
export async function deleteRegisterEntry(ports: LedgerPorts, id: string, actor: Actor): Promise<Result<{ rechecked: number }>> {
  const entry = (await ports.store.listEvidence()).find((e) => e.id === id);
  if (!entry) return { ok: false, error: ledgerCopy.notFound };
  const bound = await ports.store.claimIdsByRef('evidence', id); // read before the re-match drops the automatic ones
  await ports.store.deleteEvidence(id);
  await ports.store.insertEvent({ at: ports.now(), kind: 'evidence_changed', detail: { title: entry.title, change: 'deleted' }, actor: actor.accountId });
  const affected = uniq([...bound, ...(await rematchRegister(ports))]);
  if (affected.length) await ports.reverify(affected, actor.accountId);
  return { ok: true, rechecked: affected.length };
}

// ---------- Activity ----------
export interface ActivityRow {
  id: string;
  at: string;
  text: string;
  page: { title: string; url: string | null } | null;
  /** Account id, or null for the app itself. */
  actor: string | null;
}
const verdictText = (v: unknown): string => (typeof v === 'string' && v in verdictLabels ? verdictMeta(v as Verdict).label : '');
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const settingValue = (key: string, v: string): string => {
  if (v === '') return key === 'evidence_projects' ? ledgerCopy.valueAllProjects : ledgerCopy.valueNone;
  if (key === 'eu_consumer_facing') return v === 'true' ? ledgerCopy.valueOn : ledgerCopy.valueOff;
  return v.replace(/,/g, ', ');
};
const changeText = (c: SettingChange): string => {
  const labels: Record<string, string> = ledgerCopy.settingKeys;
  return ledgerCopy.settingChange(labels[c.key] ?? c.key, settingValue(c.key, c.from), settingValue(c.key, c.to));
};

export function eventText(e: Pick<EventRecord, 'kind' | 'detail'>): string {
  const d = e.detail ?? {};
  const t = ledgerCopy.events;
  const claim = str(d.claim);
  switch (e.kind) {
    case 'check_done':
      return t.check_done(Number(d.claims ?? 0), d.mode === 'basic' ? panelCopy.modeLabel.basic : panelCopy.modeLabel.ai);
    case 'verdict_changed':
      return t.verdict_changed(claim, verdictText(d.from), verdictText(d.to));
    case 'evidence_changed':
      if (d.change === 'added') return t.evidence_added(str(d.title));
      if (d.change === 'updated') return t.evidence_updated(str(d.title));
      if (d.change === 'deleted') return t.evidence_deleted(str(d.title));
      return t.evidence_bound(claim);
    case 'sent_to_legal':
      return t.sent_to_legal(claim, str(d.issue));
    case 'approved':
      return d.as === 'suggested' ? t.approved_suggested(claim, str(d.wording)) : t.approved(claim);
    case 'retired':
      return t.retired(str(d.wording));
    case 'rejected':
      return t.rejected(claim);
    case 'rewrite_applied':
      return t.rewrite_applied(claim, str(d.rewrite));
    case 'comment_posted':
      return d.footer === true ? t.footer_posted(Number(d.claims ?? 0)) : t.comment_posted(claim);
    case 'settings_changed':
      return t.settings_changed((Array.isArray(d.changes) ? (d.changes as SettingChange[]) : []).map(changeText).join('; '));
    default:
      return '';
  }
}

export async function activityRows(ports: LedgerPorts): Promise<{ rows: ActivityRow[]; now: string }> {
  const events = await ports.store.listEvents(100);
  const titles = await ports.confluence.getPageTitles(uniq(events.map((e) => e.contentId).filter((x): x is string => !!x)));
  const rows = events
    // Events about a page quote its text, so they are only shown to people who can see the page.
    .filter((e) => !e.contentId || titles.has(e.contentId))
    .map((e): ActivityRow => {
      const page = e.contentId ? titles.get(e.contentId)! : null;
      return { id: e.id, at: e.at, text: eventText(e), page: page ? { title: page.title, url: page.url } : null, actor: e.actor && e.actor !== 'app' ? e.actor : null };
    });
  return { rows, now: ports.now() };
}

// ---------- Diagnostics ----------
export interface EventDiagnostics {
  stored: Array<{ kind: string; total: number; siteWide: number }>;
  activityRows: number;
  /** The newest five stored events. No claim text: only what tells "not stored" from "stored but not listed". */
  last: Array<{ at: string; kind: string; page: string | null; change: string | null; listedByActivity: boolean }>;
}
export async function eventDiagnostics(ports: LedgerPorts, countByKind: () => Promise<EventDiagnostics['stored']>): Promise<EventDiagnostics> {
  const [stored, newest, activity] = await Promise.all([countByKind(), ports.store.listEvents(5), activityRows(ports)]);
  const listed = new Set(activity.rows.map((r) => r.id));
  return {
    stored,
    activityRows: activity.rows.length,
    last: newest.slice(0, 5).map((e) => ({ at: e.at, kind: e.kind, page: e.contentId, change: str(e.detail?.change) || null, listedByActivity: listed.has(e.id) })),
  };
}

// ---------- Settings ----------
export async function settingsView(ports: LedgerPorts): Promise<{ settings: Settings; projects: ProjectChoice[] }> {
  const [settings, projects] = await Promise.all([ports.store.loadSettings(), ports.jira.listAllProjects().catch(() => [])]);
  return { settings, projects };
}
/** Who changed which settings, old → new, for Activity. Nothing is logged when nothing changed. */
async function logChanges(ports: LedgerPorts, changes: SettingChange[], actor: Actor): Promise<void> {
  if (changes.length) await ports.store.insertEvent({ at: ports.now(), kind: 'settings_changed', detail: { changes }, actor: actor.accountId });
}
/** For changes made outside the form (the sample loader and its removal write the legal project and company name). */
export async function logSettingsChange(ports: LedgerPorts, before: Settings, after: Settings, actor: Actor): Promise<void> {
  await logChanges(ports, diffSettings(settingsToRows(before), settingsToRows(after)), actor);
}

export async function saveSettingsForm(ports: LedgerPorts, input: Partial<Record<keyof Settings, unknown>>, actor: Actor): Promise<{ ok: true } | { ok: false; error: string; fieldErrors: Record<string, string> }> {
  const v = validateSettings(input);
  if (!v.ok) return { ok: false, error: ledgerCopy.fixErrors, fieldErrors: v.errors };
  const changes = diffSettings(settingsToRows(await ports.store.loadSettings()), v.rows);
  await ports.store.saveSettings(v.rows);
  await logChanges(ports, changes, actor);
  return { ok: true };
}
