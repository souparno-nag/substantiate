import { describeError } from '../shared/errors';
import { addDays, addMonths, MONTH_NAMES, parseISO, toISO, fmtDate, fmtMonthYear } from '../engine/dates';
import type { NewEvidence } from '../data/evidence';
import { sampleCopy as c } from '../copy/strings';

// "Acme Notes" sample launch (brief 20; fictional). This module is outside the engine: it may use
// the real clock (the caller passes `today`) and it talks to Jira and Confluence through injected
// ports so the orchestration is unit-tested without a network.

export interface SampleDates {
  today: string;
  v41Release: string; // today - 20 days
  r2: string; // the 12th of the month two months after today
  v43Release: string; // R2 + 1 month
  r2Month: string; // "February"
  certValidUntil: string; // today + 200 days
  metricAsOf: string; // today - 10 days
  benchmarkAsOf: string; // today - 14 months
  noteAsOf: string; // today - 5 months
}

export function computeSampleDates(today: string): SampleDates {
  const t = parseISO(today);
  if (!t) throw new Error(`Invalid today: ${today}`);
  const first = addMonths(toISO({ y: t.y, m: t.m, d: 1 }), 2);
  const p = parseISO(first)!;
  const r2 = toISO({ y: p.y, m: p.m, d: 12 });
  return {
    today,
    v41Release: addDays(today, -20),
    r2,
    v43Release: addMonths(r2, 1),
    r2Month: MONTH_NAMES[p.m - 1],
    certValidUntil: addDays(today, 200),
    metricAsOf: addDays(today, -10),
    benchmarkAsOf: addMonths(today, -14),
    noteAsOf: addMonths(today, -5),
  };
}

// ---------- page bodies (ADF) ----------
const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const heading = (text: string) => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] });
const doc = (...content: unknown[]) => ({ version: 1, type: 'doc', content });

/** Launch copy: one intro line, then one paragraph per claim (brief 20.2). */
export function buildLaunchPageAdf(monthName: string): unknown {
  return doc(
    para(c.introLine),
    para(c.claims.availability),
    para(c.claims.timing(monthName)),
    para(c.claims.performance),
    para(c.claims.audit),
    para(c.claims.security),
    para(c.claims.social),
    para(c.claims.environmental),
  );
}

export function buildEvidencePageAdf(d: SampleDates): unknown {
  return doc(
    heading(c.evidencePage.benchmarkHeading),
    para(c.evidencePage.benchmarkMethod),
    para(c.evidencePage.benchmarkResult('2.1×', fmtMonthYear(d.benchmarkAsOf))),
    heading(c.evidencePage.socHeading),
    para(c.evidencePage.socSummary(fmtDate(d.certValidUntil))),
    para(c.evidencePage.note),
  );
}

/** The four register entries of brief 20.3. */
export function buildRegisterEntries(d: SampleDates, page: { id: string; url: string | null }): NewEvidence[] {
  const link = { sourceUrl: page.url, confluencePageId: page.id };
  return [
    { kind: 'certificate', claimType: 'security', title: c.register.soc2, standard: 'SOC 2', validUntil: d.certValidUntil, ...link },
    { kind: 'metric', claimType: 'social_proof', title: c.register.teams, valueNum: 412, valueUnit: 'teams', asOf: d.metricAsOf, ...link },
    {
      kind: 'benchmark', claimType: 'performance', title: c.register.benchmark, subject: c.register.benchmarkSubject, valueNum: 2.1, valueUnit: 'x',
      valueText: c.register.benchmarkBaseline, versionTested: '3.8', asOf: d.benchmarkAsOf, ...link,
    },
    { kind: 'note', claimType: 'environmental', title: c.register.renewable, valueText: c.register.renewableText, asOf: d.noteAsOf, ...link },
  ];
}

// ---------- ports ----------
export interface VersionRef {
  id: string;
  name: string;
  released: boolean;
  releaseDate: string | null;
}
export interface JiraPort {
  getProjectInfo(key: string): Promise<{ id: string; key: string; issueType: { id: string; name: string } }>;
  listVersions(projectKey: string): Promise<VersionRef[]>;
  createVersion(projectId: string, name: string, released: boolean, releaseDate: string): Promise<VersionRef>;
  findIssueBySummary(projectKey: string, summary: string): Promise<{ id: string; key: string } | null>;
  createIssue(projectKey: string, issueTypeId: string, summary: string, fixVersionId: string): Promise<{ id: string; key: string; fixVersionSet: boolean }>;
  moveToCategory(issueKey: string, category: 'indeterminate' | 'done'): Promise<string | null>;
}
export interface PageRef {
  id: string;
  url: string | null;
}
export interface ConfluencePort {
  findPageByTitle(spaceId: string, title: string): Promise<PageRef | null>;
  createPage(spaceId: string, title: string, adf: unknown): Promise<PageRef>;
}
export interface RegisterPort {
  findIdByTitle(title: string): Promise<string | null>;
  insert(e: NewEvidence): Promise<string>;
}
export interface SettingsPort {
  get(k: string): Promise<string | null>;
  set(k: string, v: string): Promise<void>;
  clear(k: string): Promise<void>;
}
export interface RemovePorts {
  deleteIssue(key: string): Promise<'deleted' | 'missing'>;
  removeVersion(id: string): Promise<'deleted' | 'missing'>;
  deletePage(id: string): Promise<'deleted' | 'missing'>;
  deleteEvidence(id: string): Promise<boolean>;
  findIssueBySummary(projectKey: string, summary: string): Promise<{ id: string; key: string } | null>;
}

/** What the loader created (and only that): recorded in settings.sample_ids so Remove sample deletes nothing else. */
export interface SampleIds {
  project: string;
  versions: Array<{ id: string; label: string }>;
  issues: Array<{ id: string; label: string }>;
  pages: Array<{ id: string; label: string }>;
  evidence: Array<{ id: string; label: string }>;
}
const emptyIds = (project = ''): SampleIds => ({ project, versions: [], issues: [], pages: [], evidence: [] });

/**
 * Reads settings.sample_ids. The first M1 build stored bare id strings for everything it touched
 * and no work items; those are normalised, and `legacy` tells Remove to look the epics up by name.
 */
export function parseSampleIds(json: string | null): { ids: SampleIds; legacy: boolean } | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    const list = (v: unknown, prefix: string): Array<{ id: string; label: string }> =>
      Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? { id: x, label: `${prefix} ${x}` } : { id: String((x as { id: unknown }).id), label: String((x as { label?: unknown }).label ?? `${prefix} ${(x as { id: unknown }).id}`) })) : [];
    const legacy = !Array.isArray(o.issues);
    return {
      legacy,
      ids: { project: String(o.project ?? ''), versions: list(o.versions, 'Version'), issues: list(o.issues, 'Work item'), pages: list(o.pages, 'Page'), evidence: list(o.evidence, 'Register entry') },
    };
  } catch {
    return null;
  }
}
const union = (a: Array<{ id: string; label: string }>, b: Array<{ id: string; label: string }>) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
export interface SampleDeps {
  today: string;
  jira: JiraPort;
  confluence: ConfluencePort;
  register: RegisterPort;
  settings: SettingsPort;
}

export interface SampleItem {
  kind: keyof typeof c.kind;
  label: string;
  status: 'created' | 'reused';
  url?: string | null;
}
export interface SampleResult {
  items: SampleItem[];
  warnings: string[];
  launchPageUrl: string | null;
}

export async function loadSample(deps: SampleDeps, args: { projectKey: string; spaceId: string }): Promise<SampleResult> {
  const d = computeSampleDates(deps.today);
  const items: SampleItem[] = [];
  const warnings: string[] = [];
  const created = emptyIds(args.projectKey);
  const { jira, confluence, register, settings } = deps;

  const project = await jira.getProjectInfo(args.projectKey);

  // Versions: names are fixed; an existing version with the same name is reused and reported.
  const existing = await jira.listVersions(args.projectKey);
  const wanted = [
    { name: 'Acme 4.1', released: true, date: d.v41Release },
    { name: 'Acme 4.2', released: false, date: d.r2 },
    { name: 'Acme 4.3', released: false, date: d.v43Release },
  ];
  const versions = await Promise.all(
    wanted.map(async (w) => {
      const found = existing.find((v) => v.name.toLowerCase() === w.name.toLowerCase());
      if (found) {
        warnings.push(c.reusedVersionWarning(found.name, found.released ? 'released' : 'unreleased'));
        items.push({ kind: 'version', label: found.name, status: 'reused' });
        return { want: w.name, id: found.id };
      }
      const v = await jira.createVersion(project.id, w.name, w.released, w.date);
      items.push({ kind: 'version', label: v.name, status: 'created' });
      created.versions.push({ id: v.id, label: v.name });
      return { want: w.name, id: v.id };
    }),
  );
  const idOf = (name: string) => versions.find((v) => v.want === name)!.id;

  // Epics (or the first standard issue type): Smart Export on 4.2, In Progress; Audit Log on 4.1, Done.
  const epicSpecs = [
    { summary: c.epics.smart, version: 'Acme 4.2', category: 'indeterminate' as const, wanted: c.statusInProgress },
    { summary: c.epics.audit, version: 'Acme 4.1', category: 'done' as const, wanted: c.statusDone },
  ];
  await Promise.all(
    epicSpecs.map(async (e) => {
      const found = await jira.findIssueBySummary(args.projectKey, e.summary);
      if (found) {
        warnings.push(c.reusedIssueWarning(found.key));
        items.push({ kind: 'epic', label: `${found.key} ${e.summary}`, status: 'reused' });
        return;
      }
      const issue = await jira.createIssue(args.projectKey, project.issueType.id, e.summary, idOf(e.version));
      if (!issue.fixVersionSet) warnings.push(c.fixVersionWarning(issue.key));
      if (!(await jira.moveToCategory(issue.key, e.category))) warnings.push(c.transitionWarning(issue.key, e.wanted));
      items.push({ kind: 'epic', label: `${issue.key} ${e.summary}`, status: 'created' });
      created.issues.push({ id: issue.key, label: `${issue.key} ${e.summary}` });
    }),
  );

  // Pages: evidence first (register entries link to it), then the launch copy.
  const ensurePage = async (title: string, adf: unknown): Promise<PageRef> => {
    const found = await confluence.findPageByTitle(args.spaceId, title);
    const page = found ?? (await confluence.createPage(args.spaceId, title, adf));
    items.push({ kind: 'page', label: title, status: found ? 'reused' : 'created', url: page.url });
    if (!found) created.pages.push({ id: page.id, label: title });
    return page;
  };
  const evidencePage = await ensurePage(c.evidenceTitle, buildEvidencePageAdf(d));
  const launchPage = await ensurePage(c.launchTitle, buildLaunchPageAdf(d.r2Month));

  // Register rows (skipped when a row with that title exists).
  for (const e of buildRegisterEntries(d, evidencePage)) {
    const found = await register.findIdByTitle(e.title);
    const id = found ?? (await register.insert(e));
    if (!found) created.evidence.push({ id, label: e.title });
    items.push({ kind: 'register', label: e.title, status: found ? 'reused' : 'created' });
  }

  // Record only what was created now, merged with an earlier load's records (never things that already existed).
  const prev = parseSampleIds(await settings.get('sample_ids'))?.ids ?? emptyIds();
  const all: SampleIds = {
    project: args.projectKey,
    versions: union(prev.versions, created.versions),
    issues: union(prev.issues, created.issues),
    pages: union(prev.pages, created.pages),
    evidence: union(prev.evidence, created.evidence),
  };
  await settings.set('sample_ids', JSON.stringify(all));
  await settings.set('legal_project_key', args.projectKey);

  const order = { version: 0, epic: 1, page: 2, register: 3 } as const;
  items.sort((a, b) => order[a.kind] - order[b.kind]);
  return { items, warnings, launchPageUrl: launchPage.url };
}

// ---------- Remove sample ----------
export interface RemoveItem {
  kind: keyof typeof c.kind;
  label: string;
  /** Why a delete failed: the error's name and HTTP status. Safe to log. */
  why?: string;
  /** What Jira said, shown to the person who clicked and never logged (messages stay out of the logs, brief 6.10). */
  jiraSays?: string;
}
export interface RemoveResult {
  deleted: RemoveItem[];
  alreadyGone: RemoveItem[];
  failed: RemoveItem[];
  nothingRecorded: boolean;
}

/** Deletes everything recorded in sample_ids (work items, versions, pages, register rows) and clears sample_ids and legal_project_key. */
/** The first message in a Jira error response ({ errorMessages: [], errors: {} }), if there is one. */
function jiraMessage(e: unknown): string | null {
  const detail = (e as { detail?: unknown }).detail;
  if (typeof detail !== 'string') return null;
  try {
    const body = JSON.parse(detail) as { errorMessages?: unknown[]; errors?: Record<string, unknown> };
    const first = body.errorMessages?.[0] ?? Object.values(body.errors ?? {})[0];
    return typeof first === 'string' && first ? first.slice(0, 200) : null;
  } catch {
    return detail.slice(0, 200) || null;
  }
}

export async function removeSample(deps: { ports: RemovePorts; settings: SettingsPort }): Promise<RemoveResult> {
  const out: RemoveResult = { deleted: [], alreadyGone: [], failed: [], nothingRecorded: false };
  const parsed = parseSampleIds(await deps.settings.get('sample_ids'));
  if (!parsed) return { ...out, nothingRecorded: true };
  const { ids, legacy } = parsed;
  const issues = [...ids.issues];
  if (legacy && ids.project) {
    // The first build didn't record work items: find the two sample epics by exact name in the recorded project.
    for (const summary of [c.epics.smart, c.epics.audit]) {
      const hit = await deps.ports.findIssueBySummary(ids.project, summary);
      if (hit) issues.push({ id: hit.key, label: `${hit.key} ${summary}` });
    }
  }
  const step = async (kind: RemoveItem['kind'], item: { id: string; label: string }, f: (id: string) => Promise<'deleted' | 'missing' | boolean>): Promise<void> => {
    const entry: RemoveItem = { kind, label: item.label };
    try {
      const r = await f(item.id);
      (r === 'missing' || r === false ? out.alreadyGone : out.deleted).push(entry);
    } catch (e) {
      // Only for Jira objects: a work item or version error is about Jira, not about page text.
      const said = kind === 'epic' || kind === 'version' ? jiraMessage(e) : null;
      out.failed.push({ ...entry, why: describeError(e), ...(said ? { jiraSays: said } : {}) });
    }
  };
  // Work items first (so versions have nothing left pointing at them), then versions, pages, register rows.
  for (const i of issues) await step('epic', i, deps.ports.deleteIssue);
  for (const v of ids.versions) await step('version', v, deps.ports.removeVersion);
  for (const p of ids.pages) await step('page', p, deps.ports.deletePage);
  for (const e of ids.evidence) await step('register', e, deps.ports.deleteEvidence);
  if (out.failed.length === 0) {
    await deps.settings.clear('sample_ids');
    await deps.settings.clear('legal_project_key');
  }
  return out;
}

export async function sampleStatus(settings: SettingsPort): Promise<{ recorded: boolean; project: string; counts: Record<keyof typeof c.kind, number> }> {
  const parsed = parseSampleIds(await settings.get('sample_ids'));
  if (!parsed) return { recorded: false, project: '', counts: { version: 0, epic: 0, page: 0, register: 0 } };
  const { ids, legacy } = parsed;
  return { recorded: true, project: ids.project, counts: { version: ids.versions.length, epic: legacy ? 2 : ids.issues.length, page: ids.pages.length, register: ids.evidence.length } };
}
