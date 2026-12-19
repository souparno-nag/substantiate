import { describe, expect, it } from 'vitest';
import { makeLedger } from './helpers/ledger-fakes';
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
    expect(rows[1].evidence).toBe('Active customer teams, 1 Jira item(s)');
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
  it('adds an entry; nothing is bound to it yet', async () => {
    const t = await checked();
    const r = await ledger.saveRegisterEntry(t.ledger, null, { ...formFromEntry({ ...register[3], confluencePageId: null }), title: 'Another note' }, actor);
    expect(r).toMatchObject({ ok: true, rechecked: 0 });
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

describe('Activity', () => {
  it('describes each kind of event and hides events about pages the viewer cannot see', async () => {
    const t = await checked();
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:01:00.000Z', kind: 'check_done', contentId: '100', detail: { claims: 7, mode: 'ai' }, actor: 'user-1' });
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:02:00.000Z', kind: 'verdict_changed', contentId: '100', detail: { claim: 'X', from: 'supported', to: 'contradicted' }, actor: 'app' });
    await t.ledger.store.insertEvent({ at: '2026-12-20T09:03:00.000Z', kind: 'evidence_changed', detail: { title: 'T', change: 'added' }, actor: 'user-1' });
    const all = (await ledger.activityRows(t.ledger)).rows;
    expect(all.map((r) => r.text)).toEqual(['Register entry added: T', "'X': Supported → Contradicted by evidence", 'Page checked: 7 claim(s), AI check']);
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
    expect(await ledger.saveSettingsForm(t.ledger, form)).toEqual({ ok: true });
    expect(t.saved[0]).toMatchObject({ regions: 'US', eu_consumer_facing: 'false', metric_max_age_days: '30' });
    expect((await t.ledger.store.loadSettings()).regions).toEqual(['US']);
  });
  it('rejects a bad form and saves nothing', async () => {
    const t = makeLedger();
    const r = await ledger.saveSettingsForm(t.ledger, { ...form, dailyCheckCap: '-1' });
    expect(!r.ok && Object.keys(r.fieldErrors)).toEqual(['dailyCheckCap']);
    expect(t.saved).toEqual([]);
  });
});
