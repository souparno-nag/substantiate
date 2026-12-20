import api, { route } from '@forge/api';
import type { JiraItem, JiraVersion } from '../engine/types';
import type { JiraPort } from '../jobs/ports';

// Jira REST through asUser (brief 7.4: UI resolvers act as the user; the sample loader creates
// versions and work items with the clicking admin's permissions).

export class JiraError extends Error {
  constructor(public status: number, public detail: string) {
    super(`Jira ${status}`);
    this.name = 'JiraError';
  }
}

async function call<T>(res: Awaited<ReturnType<ReturnType<typeof api.asUser>['requestJira']>>): Promise<T> {
  const text = await res.text();
  if (!res.ok) throw new JiraError(res.status, text.slice(0, 400));
  return (text ? JSON.parse(text) : {}) as T;
}
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export interface ProjectSummary {
  id: string;
  key: string;
  name: string;
}
export interface ProjectList {
  /** Company-managed Jira Software projects: the only valid targets for the sample (it needs versions and epics). */
  eligible: ProjectSummary[];
  /** Everything else the user can see, with a plain label, so the card can say why it isn't offered. */
  skipped: Array<ProjectSummary & { reason: 'discovery' | 'team_managed' | 'other' }>;
}
export async function listProjects(): Promise<ProjectList> {
  const r = await call<{ values: Array<ProjectSummary & { projectTypeKey?: string; style?: string }> }>(
    await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=100&orderBy=name`, { headers: { Accept: 'application/json' } }),
  );
  const out: ProjectList = { eligible: [], skipped: [] };
  for (const p of r.values) {
    const base = { id: p.id, key: p.key, name: p.name };
    if (p.projectTypeKey === 'software' && p.style === 'classic') out.eligible.push(base);
    else out.skipped.push({ ...base, reason: p.projectTypeKey === 'product_discovery' ? 'discovery' : p.projectTypeKey === 'software' ? 'team_managed' : 'other' });
  }
  return out;
}

export interface ProjectInfo {
  id: string;
  key: string;
  /** Epic if the project has one, else the first standard (non-subtask) issue type. */
  issueType: { id: string; name: string };
}
export async function getProjectInfo(key: string): Promise<ProjectInfo> {
  const p = await call<{ id: string; key: string; issueTypes: Array<{ id: string; name: string; subtask: boolean; hierarchyLevel?: number }> }>(
    await api.asUser().requestJira(route`/rest/api/3/project/${key}`, { headers: { Accept: 'application/json' } }),
  );
  const std = p.issueTypes.filter((t) => !t.subtask);
  const t = std.find((x) => x.name.toLowerCase() === 'epic') ?? std.find((x) => x.hierarchyLevel === 1) ?? std.find((x) => (x.hierarchyLevel ?? 0) === 0) ?? std[0];
  if (!t) throw new JiraError(400, 'No usable issue type');
  return { id: p.id, key: p.key, issueType: { id: t.id, name: t.name } };
}

export interface VersionInfo {
  id: string;
  name: string;
  released: boolean;
  releaseDate: string | null;
}
export async function listVersions(projectKey: string): Promise<VersionInfo[]> {
  const r = await call<Array<{ id: string; name: string; released?: boolean; releaseDate?: string }>>(
    await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}/versions`, { headers: { Accept: 'application/json' } }),
  );
  return r.map((v) => ({ id: v.id, name: v.name, released: !!v.released, releaseDate: v.releaseDate ?? null }));
}
export async function createVersion(projectId: string, name: string, released: boolean, releaseDate: string): Promise<VersionInfo> {
  const v = await call<{ id: string; name: string; released?: boolean; releaseDate?: string }>(
    await api.asUser().requestJira(route`/rest/api/3/version`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ name, projectId: Number(projectId), released, releaseDate }),
    }),
  );
  return { id: v.id, name: v.name, released: !!v.released, releaseDate: v.releaseDate ?? releaseDate };
}

export async function findIssueBySummary(projectKey: string, summary: string): Promise<{ id: string; key: string } | null> {
  const jql = `project = "${projectKey.replace(/"/g, '')}" AND summary ~ "\\"${summary.replace(/["\\]/g, '')}\\"" ORDER BY created DESC`;
  const r = await call<{ issues?: Array<{ id: string; key: string; fields: { summary: string } }> }>(
    await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ jql, fields: ['summary'], maxResults: 10 }),
    }),
  );
  const hit = (r.issues ?? []).find((i) => i.fields.summary.trim().toLowerCase() === summary.toLowerCase());
  return hit ? { id: hit.id, key: hit.key } : null;
}

export async function createIssue(projectKey: string, issueTypeId: string, summary: string, fixVersionId: string): Promise<{ id: string; key: string; fixVersionSet: boolean }> {
  const base = { project: { key: projectKey }, issuetype: { id: issueTypeId }, summary };
  const post = (fields: Record<string, unknown>) =>
    api.asUser().requestJira(route`/rest/api/3/issue`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ fields }) });
  let res = await post({ ...base, fixVersions: [{ id: fixVersionId }] });
  let fixVersionSet = true;
  if (res.status === 400) {
    // fixVersions isn't on this project's create screen: create without, then try to set it by update.
    res = await post(base);
    fixVersionSet = false;
  }
  const created = await call<{ id: string; key: string }>(res);
  if (!fixVersionSet) fixVersionSet = await setFixVersion(created.key, fixVersionId);
  return { ...created, fixVersionSet };
}

export async function setFixVersion(issueKey: string, versionId: string): Promise<boolean> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ fields: { fixVersions: [{ id: versionId }] } }),
  });
  return res.ok;
}

interface Transition {
  id: string;
  name: string;
  to: { name: string; statusCategory: { key: string } };
}
/** Moves an issue until its status is in the wanted category (up to three hops). Returns the final status name, or null. */
export async function moveToCategory(issueKey: string, category: 'indeterminate' | 'done'): Promise<string | null> {
  for (let hop = 0; hop < 3; hop++) {
    const t = await call<{ transitions: Transition[] }>(
      await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, { headers: { Accept: 'application/json' } }),
    );
    const direct = t.transitions.find((x) => x.to.statusCategory.key === category);
    const step = direct ?? (category === 'done' ? t.transitions.find((x) => x.to.statusCategory.key === 'indeterminate') : undefined);
    if (!step) return null;
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ transition: { id: step.id } }),
    });
    if (!res.ok) return null;
    if (step.to.statusCategory.key === category) return step.to.name;
  }
  return null;
}

/** Missing is fine (already deleted): returns 'deleted' | 'missing', throws on anything else. */
export async function deleteIssue(issueIdOrKey: string): Promise<'deleted' | 'missing'> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueIdOrKey}?deleteSubtasks=true`, { method: 'DELETE' });
  if (res.status === 404) return 'missing';
  if (!res.ok) throw new JiraError(res.status, (await res.text()).slice(0, 200));
  return 'deleted';
}
/** Removes a version and clears it from issues (removeAndSwap with no replacement). */
export async function removeVersion(versionId: string): Promise<'deleted' | 'missing'> {
  const res = await api.asUser().requestJira(route`/rest/api/3/version/${versionId}/removeAndSwap`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({}) });
  if (res.status === 404) return 'missing';
  if (!res.ok) throw new JiraError(res.status, (await res.text()).slice(0, 200));
  return 'deleted';
}

// ---------------------------------------------------------------------------
// Claims panel (M2). Evidence reads run asApp so a stored verdict never depends on who clicked
// (brief 7.4, 24); the picker, visibility checks and the legal work item run asUser.
// ---------------------------------------------------------------------------
type Client = 'app' | 'user';
const client = (as: Client) => (as === 'app' ? api.asApp() : api.asUser());

const ISSUE_FIELDS = ['summary', 'status', 'resolutiondate', 'fixVersions', 'issuetype', 'project'];
interface RawIssue {
  id: string;
  key: string;
  self?: string;
  fields: {
    summary?: string;
    status?: { name?: string; statusCategory?: { key?: string } };
    resolutiondate?: string | null;
    fixVersions?: Array<{ id: string }>;
    issuetype?: { name?: string };
    project?: { key?: string };
  };
}
const EXCLUDE_LEGAL = '(labels is EMPTY OR labels != "substantiate-review")';
const jqlText = (s: string) => s.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
const projectClause = (keys: string[]) => (keys.length ? `project in (${keys.map((k) => `"${k.replace(/"/g, '')}"`).join(', ')}) AND ` : '');

function toItem(i: RawIssue): JiraItem {
  const origin = i.self ? new URL(i.self).origin : null;
  const cat = i.fields.status?.statusCategory?.key;
  return {
    id: String(i.id),
    key: i.key,
    summary: i.fields.summary ?? '',
    issueType: i.fields.issuetype?.name ?? '',
    projectKey: i.fields.project?.key ?? i.key.split('-')[0],
    statusName: i.fields.status?.name ?? '',
    statusCategory: cat === 'done' ? 'done' : cat === 'new' ? 'new' : 'indeterminate',
    resolutionDate: i.fields.resolutiondate ? i.fields.resolutiondate.slice(0, 10) : null,
    fixVersionIds: (i.fields.fixVersions ?? []).map((v) => String(v.id)),
    url: origin ? `${origin}/browse/${i.key}` : undefined,
  };
}

async function searchJql(as: Client, jql: string, max: number): Promise<RawIssue[]> {
  const r = await call<{ issues?: RawIssue[] }>(
    await client(as).requestJira(route`/rest/api/3/search/jql`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ jql, fields: ISSUE_FIELDS, maxResults: max }) }),
  );
  return r.issues ?? [];
}

/** §10.3 step 3: work items whose summary matches the subject (max 5, newest first). Legal review items are never evidence. */
export async function searchCandidates(subject: string, projects: string[], as: Client = 'app'): Promise<JiraItem[]> {
  const s = jqlText(subject);
  if (!s) return [];
  const jql = `${projectClause(projects)}summary ~ "\\"${s}\\"" AND ${EXCLUDE_LEGAL} ORDER BY updated DESC`;
  return (await searchJql(as, jql, 5)).map(toItem);
}

/** Up to 30 epic summaries to tell the model which subjects exist (§10.2). */
export async function listEpicSubjects(projects: string[], as: Client = 'app'): Promise<string[]> {
  const rows = await searchJql(as, `${projectClause(projects)}issuetype = Epic ORDER BY updated DESC`, 30);
  return rows.map((r) => r.fields.summary ?? '').filter(Boolean);
}

async function bulkFetch(as: Client, ids: string[], fields: string[]): Promise<RawIssue[]> {
  const out: RawIssue[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const r = await call<{ issues?: RawIssue[] }>(
      await client(as).requestJira(route`/rest/api/3/issue/bulkfetch`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ issueIdsOrKeys: ids.slice(i, i + 100), fields }) }),
    );
    out.push(...(r.issues ?? []));
  }
  return out;
}
export async function getItems(ids: string[], as: Client = 'app'): Promise<JiraItem[]> {
  return ids.length ? (await bulkFetch(as, ids, ISSUE_FIELDS)).map(toItem) : [];
}
/** Ids of the issues the signed-in user can see (a missing id is simply not returned). */
export async function visibleIssueIds(ids: string[]): Promise<Set<string>> {
  return new Set(ids.length ? (await bulkFetch('user', ids, ['summary'])).map((i) => String(i.id)) : []);
}
export async function visibleProjectKeys(keys: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const k of keys) {
    const res = await api.asUser().requestJira(route`/rest/api/3/project/${k}`, { headers: { Accept: 'application/json' } });
    if (res.ok) out.add(k);
  }
  return out;
}

/**
 * Gone or not permitted: the evidence really isn't there. Anything else (429, 5xx) must throw, so a background
 * re-check is retried instead of reporting a release as missing.
 */
const unreadable = (status: number): boolean => status === 403 || status === 404;

/** All versions of the given projects. A project that can't be read is skipped. */
export async function getProjectVersions(keys: string[], as: Client = 'app'): Promise<JiraVersion[]> {
  const out: JiraVersion[] = [];
  for (const k of keys) {
    const res = await client(as).requestJira(route`/rest/api/3/project/${k}/versions`, { headers: { Accept: 'application/json' } });
    if (unreadable(res.status)) continue;
    if (!res.ok) throw new JiraError(res.status, 'project versions');
    const list = (await res.json()) as Array<{ id: string; name: string; released?: boolean; releaseDate?: string }>;
    for (const v of list) out.push({ id: String(v.id), name: v.name, projectKey: k, released: !!v.released, releaseDate: v.releaseDate ?? null });
  }
  return out;
}
/** Versions by id, for evidence bound directly to a version in Change evidence. */
export async function getVersionsByIds(ids: string[], as: Client = 'app'): Promise<JiraVersion[]> {
  const out: JiraVersion[] = [];
  const keyById = new Map<string, string>();
  for (const id of ids) {
    const res = await client(as).requestJira(route`/rest/api/3/version/${id}`, { headers: { Accept: 'application/json' } });
    if (unreadable(res.status)) continue;
    if (!res.ok) throw new JiraError(res.status, 'version');
    const v = (await res.json()) as { id: string; name: string; released?: boolean; releaseDate?: string; projectId?: number };
    let key = keyById.get(String(v.projectId));
    if (!key && v.projectId !== undefined) {
      const p = await client(as).requestJira(route`/rest/api/3/project/${String(v.projectId)}`, { headers: { Accept: 'application/json' } });
      if (!p.ok && !unreadable(p.status)) throw new JiraError(p.status, 'project');
      if (p.ok) key = ((await p.json()) as { key: string }).key;
      if (key) keyById.set(String(v.projectId), key);
    }
    out.push({ id: String(v.id), name: v.name, projectKey: key ?? '', released: !!v.released, releaseDate: v.releaseDate ?? null });
  }
  return out;
}

/** The same evidence reads with the signed-in user's permissions, for Rovo and MCP actions (brief 7.4). */
export const readsAsUser: JiraPort = {
  searchCandidates: (subject, projects) => searchCandidates(subject, projects, 'user'),
  listEpicSubjects: (projects) => listEpicSubjects(projects, 'user'),
  getItems: (ids) => getItems(ids, 'user'),
  getProjectVersions: (keys) => getProjectVersions(keys, 'user'),
  getVersionsByIds: (ids) => getVersionsByIds(ids, 'user'),
};

/** Versions whose name matches, in the given projects (else the first ten the user can browse). asUser. */
export async function searchVersions(queryText: string, projects: string[]): Promise<JiraVersion[]> {
  const q = jqlText(queryText);
  if (!q) return [];
  const keys = projects.length ? projects : (await listAllProjects()).map((p) => p.key);
  const lists = await Promise.all(
    keys.slice(0, 10).map(async (k): Promise<JiraVersion[]> => {
      const res = await api.asUser().requestJira(route`/rest/api/3/project/${k}/version?query=${q}&maxResults=10`, { headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      const page = (await res.json()) as { values?: Array<{ id: string; name: string; released?: boolean; releaseDate?: string }> };
      return (page.values ?? []).map((v) => ({ id: String(v.id), name: v.name, projectKey: k, released: !!v.released, releaseDate: v.releaseDate ?? null }));
    }),
  );
  return lists.flat();
}

// ---- Change evidence picker (asUser) ----
export interface PickerHit {
  kind: 'issue' | 'version';
  id: string;
  label: string;
  hint: string;
  projectKey: string;
}
export async function searchPicker(queryText: string, projects: string[]): Promise<PickerHit[]> {
  const q = jqlText(queryText);
  if (!q) return [];
  const hits: PickerHit[] = [];
  const issues = await searchJql('user', `${projectClause(projects)}summary ~ "${q}*" AND ${EXCLUDE_LEGAL} ORDER BY updated DESC`, 15);
  for (const i of issues) hits.push({ kind: 'issue', id: String(i.id), label: `${i.key} ${i.fields.summary ?? ''}`, hint: i.fields.issuetype?.name ?? '', projectKey: i.fields.project?.key ?? '' });
  for (const v of await searchVersions(queryText, projects)) {
    hits.push({ kind: 'version', id: v.id, label: v.name, hint: `${v.projectKey}${v.releaseDate ? ` · ${v.releaseDate}` : ''}${v.released ? ' · released' : ''}`, projectKey: v.projectKey });
  }
  return hits;
}

export interface ProjectChoice {
  key: string;
  name: string;
}
/** Every project the user can browse (for the legal project and evidence projects settings). */
export async function listAllProjects(): Promise<ProjectChoice[]> {
  const r = await call<{ values: Array<{ key: string; name: string }> }>(
    await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=100&orderBy=name`, { headers: { Accept: 'application/json' } }),
  );
  return r.values.map((p) => ({ key: p.key, name: p.name }));
}

// ---- Send to legal (asUser) ----
export interface LegalIssue {
  id: string;
  key: string;
  url: string | null;
}
export async function createLegalIssue(projectKey: string, summary: string, description: unknown, label: string): Promise<LegalIssue> {
  const p = await call<{ issueTypes: Array<{ id: string; name: string; subtask: boolean; hierarchyLevel?: number }> }>(
    await api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`, { headers: { Accept: 'application/json' } }),
  );
  const std = p.issueTypes.filter((t) => !t.subtask && t.name.toLowerCase() !== 'epic');
  const type = std.find((t) => t.name.toLowerCase() === 'task') ?? std.find((t) => (t.hierarchyLevel ?? 0) === 0) ?? std[0];
  if (!type) throw new JiraError(400, 'No usable issue type');
  const base = { project: { key: projectKey }, issuetype: { id: type.id }, summary, description };
  const post = (fields: Record<string, unknown>) => api.asUser().requestJira(route`/rest/api/3/issue`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ fields }) });
  let res = await post({ ...base, labels: [label] });
  let labelled = true;
  if (res.status === 400) {
    // labels isn't on this project's create screen: create without, then add by update.
    res = await post(base);
    labelled = false;
  }
  const created = await call<{ id: string; key: string; self?: string }>(res);
  if (!labelled) {
    await api.asUser().requestJira(route`/rest/api/3/issue/${created.key}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ update: { labels: [{ add: label }] } }) });
  }
  return { id: String(created.id), key: created.key, url: created.self ? `${new URL(created.self).origin}/browse/${created.key}` : null };
}

/** Ids of the versions the signed-in user can see. */
export async function visibleVersionIds(ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const id of ids) {
    const res = await api.asUser().requestJira(route`/rest/api/3/version/${id}`, { headers: { Accept: 'application/json' } });
    if (res.ok) out.add(id);
  }
  return out;
}

// ---- Legal decisions (asUser: Jira's own permissions decide who may approve) ----
export async function addComment(issueKey: string, adf: unknown): Promise<void> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ body: adf }) });
  if (!res.ok) throw new JiraError(res.status, 'comment');
}

/** Links to the work items the user can see (a missing key is simply absent). */
export async function issueUrls(keys: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!keys.length) return out;
  for (const i of await bulkFetch('user', keys, ['summary'])) if (i.self) out.set(i.key, `${new URL(i.self).origin}/browse/${i.key}`);
  return out;
}
