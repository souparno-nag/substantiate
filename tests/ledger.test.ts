import { describe, expect, it } from 'vitest';
import { makeLedger } from './helpers/ledger-fakes';
import { NOW } from './helpers/fakes';
import { runCheck } from '../src/jobs/checkWorker';
import * as ledger from '../src/resolvers/ledgerFlows';
import { EMPTY_FORM, formFromEntry } from '../src/shared/evidenceForm';
import { register } from './fixtures/bundles';

const actor = { accountId: 'user-1' };
const TEAMS = 'Trusted by 500+ teams worldwide.';

async function checked(o: Parameters<typeof makeLedger>[0] = {}) {
  const t = makeLedger(o);
  await t.checked();
  return t;
}

describe('At risk', () => {
  it('lists the five claims that are not Supported, Not supported first, with page, owner and evidence', async () => {
    const t = await checked();
    t.f.checks.get('check-1')!.ownerIds = 'owner-1';
    const { rows } = await ledger.atRisk(t.ledger);
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.group)).toEqual(['not_supported', 'not_supported', 'not_supported', 'attention', 'attention']);
    const teams = rows.find((r) => r.claimText === TEAMS)!;
    expect(teams).toMatchObject({ verdictLabel: 'Contradicted by evidence', ownerId: 'owner-1', page: { title: 'Acme Notes launch copy (sample)' }, evidence: 'Active customer teams: 412 teams' });
  });
  it('leaves out fixed and dismissed claims, and pages the viewer cannot see', async () => {
    const t = await checked();
    t.f.byText(TEAMS).state = 'dismissed';
    expect((await ledger.atRisk(t.ledger)).rows).toHaveLength(4);
    t.env.pageVisible = false;
    expect((await ledger.atRisk(t.ledger)).rows).toEqual([]);
  });
  it('masks evidence from projects the viewer cannot see', async () => {
    const t = await checked();
    t.env.hiddenIssues.add('20001');
    const { rows } = await ledger.atRisk(t.ledger);
    const avail = rows.find((r) => r.claimText.startsWith('Smart Export is available'))!;
    expect(avail.evidence).toBe("Evidence in a project you can't view.");
    expect(JSON.stringify(avail)).not.toContain('ACME-1');
  });
});

describe('Library', () => {
  const entry = (id: string, bindings: Array<{ refKind: 'evidence' | 'jira_issue'; refId: string }>, status: 'approved' | 'retired' = 'approved') => ({
    id, canonicalText: `wording ${id}`, claimType: 'social_proof' as const, bindings, status, approvedBy: 'u9', approvedAt: '2026-12-01T00:00:00.000Z',
  });
  it('is empty until something is approved', async () => {
    const t = await checked();
    expect(await ledger.libraryRows(t.ledger)).toEqual([]);
  });
  it('derives status from the claims using each entry', async () => {
    const t = await checked({ library: [entry('ok', []), entry('bad', [{ refKind: 'evidence', refId: 'ev-teams' }, { refKind: 'jira_issue', refId: '1' }]), entry('idle', []), entry('old', [], 'retired')] });
    t.f.byText('Audit Log is now live for every workspace.').libraryId = 'ok';
    t.f.byText(TEAMS).libraryId = 'bad';
    const rows = await ledger.libraryRows(t.ledger);
    expect(rows.map((r) => [r.id, r.status])).toEqual([['ok', 'supported'], ['bad', 'changed'], ['idle', 'unused'], ['old', 'retired']]);
    expect(rows[1].evidence).toBe('Active customer teams, 1 Jira item');
    expect(rows[0].evidence).toBe('Nothing on file');
  });
});

describe('Evidence register', () => {
  const benchForm = { ...EMPTY_FORM, kind: 'metric', claimType: 'social_proof', title: 'Active customer teams', value: '600', unit: 'teams', asOf: '2026-12-10' };
  it('editing an entry re-verifies the claims bound to it, and logs the change', async () => {
    const t = await checked();
    const r = await ledger.saveRegisterEntry(t.ledger, 'ev-teams', benchForm, actor);
    expect(r).toEqual({ ok: true, id: 'ev-teams', rechecked: 1 });
    expect(t.f.byText(TEAMS).verdict).toBe('supported');
    expect(t.events.at(-1)).toMatchObject({ kind: 'evidence_changed', detail: { title: 'Active customer teams', change: 'updated' }, actor: 'user-1' });
  });
  it('adds an entry, which the environmental claim picks up', async () => {
    const t = await checked();
    const r = await ledger.saveRegisterEntry(t.ledger, null, { ...formFromEntry({ ...register[3], confluencePageId: null }), title: 'Another note' }, actor);
    expect(r).toMatchObject({ ok: true, rechecked: 1 });
    expect(t.f.env.register.map((e) => e.title)).toContain('Another note');
  });
  it('returns field errors and stores nothing for a bad form', async () => {
    const t = await checked();
    const before = t.f.env.register.length;
    const r = await ledger.saveRegisterEntry(t.ledger, null, { ...EMPTY_FORM }, actor);
    expect(r.ok).toBe(false);
    expect(!r.ok && 'fieldErrors' in r && Object.keys(r.fieldErrors).sort()).toEqual(['claimType', 'kind', 'title']);
    expect(t.f.env.register).toHaveLength(before);
    expect(t.events).toEqual([]);
  });
  it('refuses to edit an entry that no longer exists', async () => {
    const t = await checked();
    expect(await ledger.saveRegisterEntry(t.ledger, 'gone', benchForm, actor)).toEqual({ ok: false, error: 'That entry no longer exists.' });
  });
});

describe('Evidence save re-matches the register (claims nobody picked evidence for)', () => {
  const SOC = 'Acme Notes is SOC 2 certified.';
  const certForm = { ...EMPTY_FORM, kind: 'certificate', claimType: 'security', title: 'SOC 2 Type II report', standard: 'SOC 2', validUntil: '2027-07-08' };
  /** A check run while the register has no SOC 2 certificate: the claim is bound to nothing. */
  async function withoutCert() {
    const t = makeLedger();
    t.f.env.register = t.f.env.register.filter((e) => e.kind !== 'certificate');
    await t.checked();
    return t;
  }
  const bound = (t: Awaited<ReturnType<typeof withoutCert>>, text: string) => t.f.bindings.get(t.f.byText(text).id) ?? [];

  it('a no_evidence claim becomes bound and re-verified after a matching entry is added', async () => {
    const t = await withoutCert();
    expect(t.f.byText(SOC).verdict).toBe('no_evidence');
    expect(bound(t, SOC)).toEqual([]);

    const r = await ledger.saveRegisterEntry(t.ledger, null, certForm, actor);
    expect(r).toEqual({ ok: true, id: 'new-ev-1', rechecked: 1 });
    expect(bound(t, SOC)).toEqual([{ refKind: 'evidence', refId: 'new-ev-1', source: 'auto' }]);
    expect(t.f.byText(SOC)).toMatchObject({ verdict: 'needs_qualifier', rewrite: 'Acme Notes has a SOC 2 Type II report from an independent auditor.' });
    expect(t.f.calls.events.some((e) => e.kind === 'verdict_changed' && e.detail!.from === 'no_evidence')).toBe(true);
  });

  it('leaves evidence a person picked alone, including "None"', async () => {
    const none = await withoutCert();
    const id = none.f.byText(SOC).id;
    none.f.bindings.set(id, [{ refKind: 'evidence', refId: 'none', source: 'user' }]);
    await ledger.saveRegisterEntry(none.ledger, null, certForm, actor);
    expect(none.f.bindings.get(id)).toEqual([{ refKind: 'evidence', refId: 'none', source: 'user' }]);
    expect(none.f.byText(SOC).verdict).toBe('no_evidence');

    const picked = await withoutCert();
    const pid = picked.f.byText(SOC).id;
    picked.f.bindings.set(pid, [{ refKind: 'evidence', refId: 'ev-renew', source: 'user' }]);
    await ledger.saveRegisterEntry(picked.ledger, null, certForm, actor);
    expect(picked.f.bindings.get(pid)).toEqual([{ refKind: 'evidence', refId: 'ev-renew', source: 'user' }]);
  });

  it('leaves a claim bound through the library alone (brief 9.3)', async () => {
    const t = await withoutCert();
    const id = t.f.byText(SOC).id;
    t.f.bindings.set(id, [{ refKind: 'library', refId: 'lib-1', source: 'library' }]);
    await ledger.saveRegisterEntry(t.ledger, null, certForm, actor);
    expect(t.f.bindings.get(id)).toEqual([{ refKind: 'library', refId: 'lib-1', source: 'library' }]);
  });

  it('keeps the Jira binding when it adds a benchmark to a performance claim', async () => {
    const t = makeLedger();
    t.f.env.register = t.f.env.register.filter((e) => e.kind !== 'benchmark');
    await t.checked();
    const PERF = 'Exports run 2× faster than before.';
    const before = bound(t, PERF).filter((b) => b.refKind !== 'evidence');
    expect(t.f.byText(PERF).verdict).toBe('no_evidence');
    await ledger.saveRegisterEntry(t.ledger, null, { ...EMPTY_FORM, kind: 'benchmark', claimType: 'performance', title: 'Export speed benchmark', subject: 'export speed', value: '2.1', unit: 'x', versionTested: '3.8', asOf: '2026-10-20' }, actor);
    expect(bound(t, PERF)).toEqual([...before, { refKind: 'evidence', refId: 'new-ev-1', source: 'auto' }]);
    expect(t.f.byText(PERF).verdict).not.toBe('no_evidence');
  });

  it('unbinds an entry that was edited so it no longer matches', async () => {
    const t = await checked();
    await ledger.saveRegisterEntry(t.ledger, 'ev-soc2', { ...certForm, standard: 'ISO 27001' }, actor);
    expect(bound(t, SOC)).toEqual([]);
    expect(t.f.byText(SOC).verdict).toBe('no_evidence');
  });

  it('skips claims whose wording was already applied', async () => {
    const t = await withoutCert();
    t.f.byText(SOC).state = 'fixed';
    expect(await ledger.saveRegisterEntry(t.ledger, null, certForm, actor)).toMatchObject({ rechecked: 0 });
    expect(bound(t, SOC)).toEqual([]);
  });
});

describe('Activity', () => {
  it('describes each kind of event and hides events about pages the viewer cannot see', async () => {
    const t = await checked();
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:01:00.000Z', kind: 'check_done', contentId: '100', detail: { claims: 7, mode: 'ai' }, actor: 'user-1' });
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:02:00.000Z', kind: 'verdict_changed', contentId: '100', detail: { claim: 'X', from: 'supported', to: 'contradicted' }, actor: 'app' });
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:03:00.000Z', kind: 'evidence_changed', detail: { title: 'T', change: 'added' }, actor: 'user-1' });
    const all = (await ledger.activityRows(t.ledger)).rows;
    expect(all.map((r) => r.text)).toEqual(['Register entry added: T', "'X': Supported → Contradicted by evidence", 'Page checked: 7 claims, AI check']);
    expect(all[1].actor).toBeNull();
    expect(all[2]).toMatchObject({ actor: 'user-1', page: { title: 'Acme Notes launch copy (sample)' } });
    t.env.pageVisible = false;
    expect((await ledger.activityRows(t.ledger)).rows.map((r) => r.text)).toEqual(['Register entry added: T']);
  });
  it('has a sentence for every event kind', () => {
    for (const kind of ['check_done', 'verdict_changed', 'evidence_changed', 'sent_to_legal', 'approved', 'rejected', 'rewrite_applied', 'comment_posted'] as const) {
      expect(ledger.eventText({ kind, detail: { claim: 'c', title: 't', issue: 'K-1', rewrite: 'r', from: 'stale', to: 'supported', claims: 1 } }), kind).not.toBe('');
    }
    expect(ledger.eventText({ kind: 'sent_to_legal', detail: { claim: 'c', issue: 'K-1' } })).toBe("'c' sent to legal as K-1");
  });
});

describe('Settings', () => {
  const form = { regions: ['US'], euConsumerFacing: false, benchmarkMaxAgeMonths: '6', metricMaxAgeDays: '30', certWarningDays: '10', evidenceProjects: ['ACME'], legalProjectKey: 'LEG', dailyCheckCap: '50', maxPageChars: '20000', maxTextChars: '3000', llmModel: 'claude-haiku-5-5', companyName: 'Acme Notes' };
  it('shows current settings and the projects', async () => {
    const t = makeLedger();
    const v = await ledger.settingsView(t.ledger);
    expect(v.settings.regions).toEqual(['EU', 'US']);
    expect(v.projects).toEqual([{ key: 'ACME', name: 'Acme' }]);
  });
  it('saves a valid form and the next check uses it', async () => {
    const t = makeLedger();
    expect(await ledger.saveSettingsForm(t.ledger, form, actor)).toEqual({ ok: true });
    expect(t.saved[0]).toMatchObject({ regions: 'US', eu_consumer_facing: 'false', metric_max_age_days: '30' });
    expect((await t.ledger.store.loadSettings()).regions).toEqual(['US']);
  });
  it('rejects a bad form and saves nothing', async () => {
    const t = makeLedger();
    const r = await ledger.saveSettingsForm(t.ledger, { ...form, dailyCheckCap: '-1' }, actor);
    expect(!r.ok && Object.keys(r.fieldErrors)).toEqual(['dailyCheckCap']);
    expect(t.saved).toEqual([]);
  });
});

describe('Settings changes are logged in Activity', () => {
  const unchanged = { regions: ['EU', 'US'], euConsumerFacing: true, benchmarkMaxAgeMonths: '12', metricMaxAgeDays: '90', certWarningDays: '30', evidenceProjects: [] as string[], legalProjectKey: 'LEG', dailyCheckCap: '200', maxPageChars: '20000', maxTextChars: '3000', llmModel: 'claude-haiku-5-5', companyName: '' };
  const settingsEvents = (t: ReturnType<typeof makeLedger>) => t.events.filter((e) => e.kind === 'settings_changed');

  it('records who changed which keys, old and new, and only those', async () => {
    const t = makeLedger();
    await ledger.saveSettingsForm(t.ledger, { ...unchanged, dailyCheckCap: '50', euConsumerFacing: false, legalProjectKey: '' }, actor);
    expect(settingsEvents(t)).toHaveLength(1);
    expect(settingsEvents(t)[0]).toMatchObject({ actor: 'user-1', contentId: null });
    expect(settingsEvents(t)[0].detail).toEqual({
      changes: [
        { key: 'eu_consumer_facing', from: 'true', to: 'false' },
        { key: 'legal_project_key', from: 'LEG', to: '' },
        { key: 'daily_check_cap', from: '200', to: '50' },
      ],
    });
  });

  it('shows the change in Activity in words', async () => {
    const t = makeLedger();
    await ledger.saveSettingsForm(t.ledger, { ...unchanged, dailyCheckCap: '50', euConsumerFacing: false, legalProjectKey: '', evidenceProjects: ['ACME'] }, actor);
    const [row] = (await ledger.activityRows(t.ledger)).rows;
    expect(row.text).toBe('Settings changed: EU consumer copy: on → off; Evidence projects: all visible → ACME; Legal project: LEG → none; AI checks per day: 200 → 50');
    expect(row.actor).toBe('user-1');
  });

  it('logs nothing when nothing changed, when only the order differs, or when the form is rejected', async () => {
    const t = makeLedger();
    await ledger.saveSettingsForm(t.ledger, unchanged, actor);
    await ledger.saveSettingsForm(t.ledger, { ...unchanged, regions: ['US', 'EU'] }, actor);
    await ledger.saveSettingsForm(t.ledger, { ...unchanged, dailyCheckCap: '-1' }, actor);
    expect(settingsEvents(t)).toEqual([]);
  });

  it('logs what the sample loader or its removal changed', async () => {
    const t = makeLedger({ legalProject: '' });
    const before = await t.ledger.store.loadSettings();
    t.f.env.settings.legal_project_key = 'ACME';
    t.f.env.settings.company_name = 'Acme Notes';
    await ledger.logSettingsChange(t.ledger, before, await t.ledger.store.loadSettings(), actor);
    expect(settingsEvents(t)[0].detail).toEqual({
      changes: [
        { key: 'legal_project_key', from: '', to: 'ACME' },
        { key: 'company_name', from: '', to: 'Acme Notes' },
      ],
    });
  });
});

describe('adding or removing an entry shows in Activity, with the verdicts it changed', () => {
  const isoPage = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Acme Notes is ISO 27001 certified.' }] }] };
  const isoForm = { ...EMPTY_FORM, kind: 'certificate', claimType: 'security', title: 'ISO 27001 certificate', standard: 'ISO 27001', validUntil: '2027-07-08' };
  const shown = async (t: ReturnType<typeof makeLedger>) => (await ledger.activityRows(t.ledger)).rows.map((r) => r.text);

  it('add after a check: "entry added" and the claim\'s verdict change', async () => {
    const t = makeLedger({ oneEventLog: true });
    await runCheck(t.f.deps, t.f.addCheck({ adf: isoPage }), NOW);
    expect(await ledger.saveRegisterEntry(t.ledger, null, isoForm, actor)).toMatchObject({ ok: true, rechecked: 1 });
    expect(await shown(t)).toEqual(
      expect.arrayContaining(['Register entry added: ISO 27001 certificate', "'Acme Notes is ISO 27001 certified.': No evidence found → Supported"]),
    );
  });
  it('add before any check: "entry added" alone', async () => {
    const t = makeLedger({ oneEventLog: true });
    await ledger.saveRegisterEntry(t.ledger, null, isoForm, actor);
    expect(await shown(t)).toEqual(['Register entry added: ISO 27001 certificate']);
  });

  it('delete: logs it, drops the automatic binding and re-verifies', async () => {
    const t = await checked({ oneEventLog: true });
    const soc = t.f.byText('Acme Notes is SOC 2 certified.');
    expect(await ledger.deleteRegisterEntry(t.ledger, 'ev-soc2', actor)).toEqual({ ok: true, rechecked: 1 });
    expect(t.f.env.register.map((e) => e.id)).not.toContain('ev-soc2');
    expect(t.f.bindings.get(soc.id)).toEqual([]);
    expect(t.f.byText(soc.claimText).verdict).toBe('no_evidence');
    expect(await shown(t)).toEqual(expect.arrayContaining(['Register entry deleted: SOC 2 Type II report']));
  });
  it('delete: a claim where a person picked that entry keeps the choice and has no evidence', async () => {
    const t = await checked({ oneEventLog: true });
    const id = t.f.byText('Trusted by 500+ teams worldwide.').id;
    t.f.bindings.set(id, [{ refKind: 'evidence', refId: 'ev-teams', source: 'user' }]);
    await ledger.deleteRegisterEntry(t.ledger, 'ev-teams', actor);
    expect(t.f.bindings.get(id)).toEqual([{ refKind: 'evidence', refId: 'ev-teams', source: 'user' }]);
    expect(t.f.byText('Trusted by 500+ teams worldwide.').verdict).toBe('no_evidence');
  });
  it('delete: an unknown id changes nothing', async () => {
    const t = await checked({ oneEventLog: true });
    expect(await ledger.deleteRegisterEntry(t.ledger, 'gone', actor)).toEqual({ ok: false, error: 'That entry no longer exists.' });
    expect(t.events.filter((e) => e.kind === 'evidence_changed')).toEqual([]);
  });
});

describe('Events by kind (diagnostics): stored versus listed', () => {
  it('counts what is stored and says whether Activity lists each of the last five', async () => {
    const t = await checked();
    for (const [i, title] of ['a', 'b', 'c', 'd', 'e'].entries()) {
      await t.ledger.store.insertEvent({ at: `2026-12-20T09:0${i}:00.000Z`, kind: 'evidence_changed', detail: { title, change: 'added' }, actor: 'u' });
    }
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:09:00.000Z', kind: 'comment_posted', contentId: '999', detail: { claim: 'secret page text' }, actor: 'u' });
    const out = await ledger.eventDiagnostics(t.ledger, async () => [{ kind: 'evidence_changed', total: 5, siteWide: 5 }]);
    expect(out.stored).toEqual([{ kind: 'evidence_changed', total: 5, siteWide: 5 }]);
    expect(out.activityRows).toBe(5);
    expect(out.last).toHaveLength(5);
    expect(out.last[0]).toEqual({ at: '2026-12-20T09:09:00.000Z', kind: 'comment_posted', page: '999', change: null, listedByActivity: false });
    expect(out.last[1]).toEqual({ at: '2026-12-20T09:04:00.000Z', kind: 'evidence_changed', page: null, change: 'added', listedByActivity: true });
    expect(JSON.stringify(out)).not.toContain('secret page text');
  });
});
