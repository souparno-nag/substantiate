import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import { buildEvidencePageAdf, buildLaunchPageAdf, buildRegisterEntries, computeSampleDates, loadSample, parseSampleIds, removeSample, sampleStatus } from '../src/sample/acme';
import type { ConfluencePort, JiraPort, RegisterPort, SampleDeps, VersionRef } from '../src/sample/acme';
import type { NewEvidence } from '../src/data/evidence';
import { flattenAdf } from '../src/engine/adf';
import { extractClaims } from '../src/engine/extract';

describe('computeSampleDates (brief 20.1, 20.3)', () => {
  const d = computeSampleDates('2026-12-20');
  it('matches the 20.4 test date', () => {
    expect(d.r2).toBe('2027-02-12');
    expect(d.r2Month).toBe('February');
    expect(d.v43Release).toBe('2027-03-12');
    expect(d.v41Release).toBe('2026-11-30');
    expect(d.certValidUntil).toBe('2027-07-08');
    expect(d.metricAsOf).toBe('2026-12-10');
    expect(d.benchmarkAsOf).toBe('2025-10-20');
    expect(d.noteAsOf).toBe('2026-07-20');
  });
  it('rolls over the year', () => {
    expect(computeSampleDates('2026-11-05').r2).toBe('2027-01-12');
    expect(computeSampleDates('2026-10-31').r2).toBe('2026-12-12');
    expect(computeSampleDates('2027-01-31').r2Month).toBe('March');
  });
});

describe('page bodies', () => {
  it('the launch page builder equals tests/fixtures/acme-page.json', () => {
    expect(buildLaunchPageAdf('February')).toEqual(acmePage);
  });
  it('the launch page yields the seven claims in order', () => {
    const claims = extractClaims(flattenAdf(buildLaunchPageAdf('February')), { mode: 'basic', today: '2026-12-20' });
    expect(claims.map((c) => c.type)).toEqual(['availability', 'timing', 'performance', 'availability', 'security', 'social_proof', 'environmental']);
  });
  it('the evidence page carries the benchmark method and the SOC 2 summary', () => {
    const text = JSON.stringify(buildEvidencePageAdf(computeSampleDates('2026-12-20')));
    for (const s of ['v3.8', 'v3.6', '10,000 notes', 'median of 5 runs', 'SOC 2 Type II', '8 Jul 2027', 'October 2025']) expect(text).toContain(s);
  });
  it('the register entries are the four of 20.3', () => {
    const es = buildRegisterEntries(computeSampleDates('2026-12-20'), { id: 'p1', url: 'https://x.invalid/p1' });
    expect(es.map((e) => [e.kind, e.title])).toEqual([
      ['certificate', 'SOC 2 Type II report'], ['metric', 'Active customer teams'], ['benchmark', 'Export speed benchmark'], ['note', 'Renewable electricity'],
    ]);
    expect(es[2]).toMatchObject({ valueNum: 2.1, valueUnit: 'x', versionTested: '3.8', subject: 'export speed', valueText: 'than v3.6', asOf: '2025-10-20', sourceUrl: 'https://x.invalid/p1', confluencePageId: 'p1' });
    expect(es[1]).toMatchObject({ valueNum: 412, valueUnit: 'teams', asOf: '2026-12-10' });
    expect(es[0]).toMatchObject({ standard: 'SOC 2', validUntil: '2027-07-08' });
    expect(es[3].valueText).toBe('Our EU data centres run on 100% renewable electricity (2026 audit)');
  });
});

function fakes(opts: { versions?: VersionRef[]; issues?: Record<string, string>; pages?: Record<string, string>; titles?: string[]; noFix?: boolean; noMove?: boolean; settings?: Record<string, string> } = {}) {
  const log: string[] = [];
  const settings: Record<string, string> = { ...(opts.settings ?? {}) };
  const inserted: NewEvidence[] = [];
  let n = 0;
  const jira: JiraPort = {
    getProjectInfo: async (key) => ({ id: '10000', key, issueType: { id: '10001', name: 'Epic' } }),
    listVersions: async () => opts.versions ?? [],
    createVersion: async (_pid, name, released, date) => {
      log.push(`version ${name} released=${released} date=${date}`);
      return { id: `v:${name}`, name, released, releaseDate: date };
    },
    findIssueBySummary: async (_k, s) => (opts.issues?.[s] ? { id: 'i0', key: opts.issues[s] } : null),
    createIssue: async (k, _t, summary, fix) => {
      log.push(`issue ${summary} fix=${fix}`);
      return { id: `i${++n}`, key: `${k}-${n}`, fixVersionSet: !opts.noFix };
    },
    moveToCategory: async (key, cat) => {
      log.push(`move ${key} ${cat}`);
      return opts.noMove ? null : cat;
    },
  };
  const confluence: ConfluencePort = {
    findPageByTitle: async (_s, title) => (opts.pages?.[title] ? { id: opts.pages[title], url: `https://x.invalid/${opts.pages[title]}` } : null),
    createPage: async (_s, title) => {
      log.push(`page ${title}`);
      return { id: `p${++n}`, url: `https://x.invalid/p${n}` };
    },
  };
  const register: RegisterPort = {
    findIdByTitle: async (t) => (opts.titles?.includes(t) ? 'existing' : null),
    insert: async (e) => {
      inserted.push(e);
      return `e${++n}`;
    },
  };
  const deps: SampleDeps = { today: '2026-12-20', jira, confluence, register, settings: { get: async (k) => settings[k] ?? null, set: async (k, v) => void (settings[k] = v), clear: async (k) => void delete settings[k] } };
  return { deps, log, settings, inserted };
}

describe('loadSample', () => {
  it('creates the 20.1 Jira objects with fixed names, then pages, then register rows', async () => {
    const f = fakes();
    const r = await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    expect(f.log.filter((l) => l.startsWith('version')).sort()).toEqual([
      'version Acme 4.1 released=true date=2026-11-30',
      'version Acme 4.2 released=false date=2027-02-12',
      'version Acme 4.3 released=false date=2027-03-12',
    ]);
    expect(f.log.filter((l) => l.startsWith('issue')).length).toBe(2);
    expect(f.log.filter((l) => l.startsWith('move')).map((l) => l.split(' ')[2]).sort()).toEqual(['done', 'indeterminate']);
    const idx = (s: string) => f.log.findIndex((l) => l.startsWith(s));
    expect(idx('page Acme evidence (sample)')).toBeLessThan(idx('page Acme Notes launch copy (sample)'));
    expect(f.log.filter((l) => l.startsWith('page'))).toHaveLength(2);
    expect(f.inserted).toHaveLength(4);
    expect(r.items.filter((i) => i.status === 'created')).toHaveLength(3 + 2 + 2 + 4);
    expect(r.warnings).toEqual([]);
    expect(r.launchPageUrl).toMatch(/^https:\/\/x\.invalid\/p/);
    expect(f.settings.legal_project_key).toBe('SW');
    const ids = JSON.parse(f.settings.sample_ids);
    expect(ids).toMatchObject({ project: 'SW' });
    expect(ids.versions).toHaveLength(3);
    expect(ids.issues).toHaveLength(2);
    expect(ids.pages).toHaveLength(2);
    expect(ids.evidence).toHaveLength(4);
  });
  it('gives Smart Export Acme 4.2 and Audit Log Acme 4.1', async () => {
    const f = fakes();
    await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    expect(f.log).toContain('issue Smart Export fix=v:Acme 4.2');
    expect(f.log).toContain('issue Audit Log fix=v:Acme 4.1');
  });
  it('reuses existing versions by exact name and says so', async () => {
    const f = fakes({ versions: [{ id: 'old42', name: 'Acme 4.2', released: false, releaseDate: '2030-01-01' }] });
    const r = await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    expect(f.log.filter((l) => l.startsWith('version'))).toHaveLength(2);
    expect(f.log.find((l) => l.startsWith('issue Smart'))).toContain('fix=old42');
    expect(r.items.find((i) => i.label === 'Acme 4.2')?.status).toBe('reused');
    expect(r.warnings).toEqual(['Version Acme 4.2 already existed (unreleased), so it was reused as it is.']);
  });
  it('is idempotent: existing issues, pages and register rows are reused, not duplicated', async () => {
    const f = fakes({
      versions: ['Acme 4.1', 'Acme 4.2', 'Acme 4.3'].map((name, i) => ({ id: `x${i}`, name, released: i === 0, releaseDate: null })),
      issues: { 'Smart Export': 'SW-1', 'Audit Log': 'SW-2' },
      pages: { 'Acme evidence (sample)': 'p1', 'Acme Notes launch copy (sample)': 'p2' },
      titles: ['SOC 2 Type II report', 'Active customer teams', 'Export speed benchmark', 'Renewable electricity'],
    });
    const r = await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    expect(f.log).toEqual([]);
    expect(f.inserted).toEqual([]);
    expect(r.items.every((i) => i.status === 'reused')).toBe(true);
  });
  it('warns, rather than fails, when a fix version or a transition cannot be set', async () => {
    const f = fakes({ noFix: true, noMove: true });
    const r = await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    expect(r.warnings).toHaveLength(4);
    expect(r.warnings.some((w) => w.includes('fix version'))).toBe(true);
    expect(r.warnings.some((w) => w.includes('could not be moved'))).toBe(true);
  });
  it('lists items in a stable order: versions, work items, pages, register', async () => {
    const r = await loadSample(fakes().deps, { projectKey: 'SW', spaceId: '77' });
    expect(r.items.map((i) => i.kind)).toEqual(['version', 'version', 'version', 'epic', 'epic', 'page', 'page', 'register', 'register', 'register', 'register']);
  });
});

describe('sample_ids records only what was created', () => {
  it('reused versions, issues, pages and rows are not recorded', async () => {
    const f = fakes({
      versions: [{ id: 'old42', name: 'Acme 4.2', released: false, releaseDate: null }],
      issues: { 'Audit Log': 'SW-2' },
      pages: { 'Acme evidence (sample)': 'p1' },
      titles: ['Renewable electricity'],
    });
    await loadSample(f.deps, { projectKey: 'SW', spaceId: '77' });
    const ids = JSON.parse(f.settings.sample_ids);
    expect(ids.versions.map((v: { label: string }) => v.label).sort()).toEqual(['Acme 4.1', 'Acme 4.3']);
    expect(ids.issues).toHaveLength(1);
    expect(ids.pages.map((p: { label: string }) => p.label)).toEqual(['Acme Notes launch copy (sample)']);
    expect(ids.evidence).toHaveLength(3);
  });
  it('a second load merges with the first record instead of replacing it', async () => {
    const first = fakes();
    await loadSample(first.deps, { projectKey: 'SW', spaceId: '77' });
    const second = fakes({ settings: { sample_ids: first.settings.sample_ids }, issues: { 'Smart Export': 'SW-1', 'Audit Log': 'SW-2' } });
    await loadSample(second.deps, { projectKey: 'SW', spaceId: '77' });
    expect(JSON.parse(second.settings.sample_ids).issues).toHaveLength(2);
  });
});

function removeFakes(settings: Record<string, string>, over: { failPage?: string; missingIssue?: string; epics?: Record<string, string> } = {}) {
  const log: string[] = [];
  const store = { ...settings };
  const ports = {
    deleteIssue: async (k: string) => (log.push(`issue ${k}`), k === over.missingIssue ? ('missing' as const) : ('deleted' as const)),
    removeVersion: async (id: string) => (log.push(`version ${id}`), 'deleted' as const),
    deletePage: async (id: string) => {
      log.push(`page ${id}`);
      if (id === over.failPage) throw new Error('403');
      return 'deleted' as const;
    },
    deleteEvidence: async (id: string) => (log.push(`row ${id}`), true),
    findIssueBySummary: async (_p: string, s: string) => (over.epics?.[s] ? { id: 'x', key: over.epics[s] } : null),
  };
  const settingsPort = { get: async (k: string) => store[k] ?? null, set: async (k: string, v: string) => void (store[k] = v), clear: async (k: string) => void delete store[k] };
  return { log, store, deps: { ports, settings: settingsPort } };
}
const recorded = JSON.stringify({
  project: 'SW',
  versions: [{ id: 'v1', label: 'Acme 4.1' }],
  issues: [{ id: 'SW-1', label: 'SW-1 Smart Export' }],
  pages: [{ id: 'p1', label: 'Acme evidence (sample)' }],
  evidence: [{ id: 'e1', label: 'SOC 2 Type II report' }],
});

describe('removeSample', () => {
  it('deletes work items, then versions, pages and register rows, and clears the settings', async () => {
    const r = removeFakes({ sample_ids: recorded, legal_project_key: 'SW', llm_model: 'keep' });
    const out = await removeSample(r.deps);
    expect(r.log).toEqual(['issue SW-1', 'version v1', 'page p1', 'row e1']);
    expect(out.deleted.map((d) => d.label)).toEqual(['SW-1 Smart Export', 'Acme 4.1', 'Acme evidence (sample)', 'SOC 2 Type II report']);
    expect(r.store).toEqual({ llm_model: 'keep' });
  });
  it('reports things that were already gone', async () => {
    const r = removeFakes({ sample_ids: recorded }, { missingIssue: 'SW-1' });
    const out = await removeSample(r.deps);
    expect(out.alreadyGone.map((d) => d.label)).toEqual(['SW-1 Smart Export']);
    expect(out.failed).toEqual([]);
  });
  it('keeps the record when something fails, so Remove can be run again', async () => {
    const r = removeFakes({ sample_ids: recorded, legal_project_key: 'SW' }, { failPage: 'p1' });
    const out = await removeSample(r.deps);
    expect(out.failed.map((d) => d.label)).toEqual(['Acme evidence (sample)']);
    expect(out.deleted).toHaveLength(3);
    expect(r.store.sample_ids).toBe(recorded);
  });
  it('says why a delete failed, by status, never by message', async () => {
    const r = removeFakes({ sample_ids: recorded });
    r.deps.ports.deleteIssue = async () => {
      throw Object.assign(new Error('You do not have permission to delete Smart Export'), { name: 'JiraError', status: 403 });
    };
    const out = await removeSample(r.deps);
    expect(out.failed).toEqual([{ kind: 'epic', label: 'SW-1 Smart Export', why: 'JiraError 403' }]);
  });
  it('passes on what Jira said for a Jira object, and keeps it out of the logged reason', async () => {
    const r = removeFakes({ sample_ids: recorded });
    r.deps.ports.removeVersion = async () => {
      throw Object.assign(new Error('Jira 400'), { name: 'JiraError', status: 400, detail: '{"errorMessages":["You cannot remove this version."],"errors":{}}' });
    };
    const out = await removeSample(r.deps);
    expect(out.failed).toEqual([{ kind: 'version', label: 'Acme 4.1', why: 'JiraError 400', jiraSays: 'You cannot remove this version.' }]);
  });
  it('with nothing recorded it does nothing', async () => {
    const r = removeFakes({});
    expect(await removeSample(r.deps)).toMatchObject({ nothingRecorded: true, deleted: [] });
    expect(r.log).toEqual([]);
  });
  it('legacy records (bare ids, no work items) find the two epics by name in the recorded project', async () => {
    const legacy = JSON.stringify({ project: 'MOB', versions: ['10040'], pages: ['p1'], evidence: ['e1'] });
    const r = removeFakes({ sample_ids: legacy }, { epics: { 'Smart Export': 'MOB-3', 'Audit Log': 'MOB-4' } });
    await removeSample(r.deps);
    expect(r.log).toEqual(['issue MOB-3', 'issue MOB-4', 'version 10040', 'page p1', 'row e1']);
    expect(parseSampleIds(legacy)?.legacy).toBe(true);
    expect(parseSampleIds(recorded)?.legacy).toBe(false);
    expect(parseSampleIds('not json')).toBeNull();
  });
  it('sampleStatus counts what Remove would delete', async () => {
    const r = removeFakes({ sample_ids: recorded });
    expect(await sampleStatus(r.deps.settings)).toEqual({ recorded: true, project: 'SW', counts: { version: 1, epic: 1, page: 1, register: 1 } });
    expect((await sampleStatus(removeFakes({}).deps.settings)).recorded).toBe(false);
  });
});
