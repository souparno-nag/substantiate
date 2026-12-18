import api, { route } from '@forge/api';

// Jira REST through asUser (brief 7.4: UI resolvers act as the user; the sample loader creates
// versions and work items with the clicking admin's permissions).

export class JiraError extends Error {
  constructor(public status: number, public detail: string) {
    super(`Jira ${status}`);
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
