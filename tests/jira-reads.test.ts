import { describe, expect, it, vi } from 'vitest';

// A background re-check must not mistake a busy or failing Jira for a missing release.

const answers = new Map<string, { status: number; body?: unknown }>();
vi.mock('@forge/api', () => {
  const requestJira = async (path: string) => {
    const a = answers.get(path) ?? { status: 404 };
    return { ok: a.status < 300, status: a.status, json: async () => a.body, text: async () => JSON.stringify(a.body ?? '') };
  };
  return {
    default: { asApp: () => ({ requestJira }), asUser: () => ({ requestJira }) },
    route: (s: TemplateStringsArray, ...v: unknown[]) => s.reduce((out, part, i) => out + part + (i < v.length ? String(v[i]) : ''), ''),
  };
});

const { getProjectVersions, getVersionsByIds } = await import('../src/atlassian/jira');

describe('version reads for evidence (asApp)', () => {
  const versions = '/rest/api/3/project/ACME/versions';

  it.each([403, 404])('skips a project that is gone or hidden (%i)', async (status) => {
    answers.set(versions, { status });
    expect(await getProjectVersions(['ACME'])).toEqual([]);
  });

  it.each([429, 500, 503])('throws on %i, so the job is retried', async (status) => {
    answers.set(versions, { status });
    await expect(getProjectVersions(['ACME'])).rejects.toMatchObject({ status });
    answers.set('/rest/api/3/version/1', { status });
    await expect(getVersionsByIds(['1'])).rejects.toMatchObject({ status });
  });

  it('skips a deleted version', async () => {
    answers.set('/rest/api/3/version/1', { status: 404 });
    expect(await getVersionsByIds(['1'])).toEqual([]);
  });
});
