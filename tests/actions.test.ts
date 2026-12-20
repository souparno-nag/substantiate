import { afterEach, describe, expect, it, vi } from 'vitest';
import llmMock from './fixtures/llm-acme-mock.json';
import acmePage from './fixtures/acme-page.json';
import { acmeState } from './fixtures/bundles';
import { makeFakes, NOW } from './helpers/fakes';
import { makeFlow } from './helpers/flow-fakes';
import { makeLedger } from './helpers/ledger-fakes';
import { searchJira } from './helpers/pipeline';
import { claimsAtRisk, pickLimit } from '../src/actions/atRisk';
import { checkText, cutText, flatFromText, LLM_TIMEOUT_MS, pickRegions } from '../src/actions/checkText';
import type { CheckTextPorts } from '../src/actions/checkText';
import { findEvidence } from '../src/actions/findEvidence';
import { getPageClaims, pickPage } from '../src/actions/getPageClaims';
import { listApprovedClaims } from '../src/actions/listApproved';
import { sendClaimToLegal } from '../src/actions/sendToLegal';
import { flattenAdf } from '../src/engine/adf';
import { parseLlmArguments } from '../src/engine/extract';
import type { LibraryEntry } from '../src/engine/types';
import { runCheck } from '../src/jobs/checkWorker';
import { reverifyClaims } from '../src/jobs/reverify';
import { toJson } from '../src/shared/actionResult';
import type { CheckRecord } from '../src/shared/records';

const actor = { accountId: 'user-1' };
const COPY = flattenAdf(acmePage).text;
const ai = async () => ({ claims: parseLlmArguments(llmMock), tokensIn: 900, tokensOut: 300 });
const consent = () => Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' });

function textPorts(o: Parameters<typeof makeFakes>[0] = {}) {
  const f = makeFakes(o);
  const inserted: Array<Pick<CheckRecord, 'id' | 'contentKind' | 'contentId' | 'flatJson' | 'requestedBy'>> = [];
  const ports: CheckTextPorts = {
    now: () => NOW,
    newId: () => 'text-check',
    store: {
      ...f.deps.store,
      insertCheck: async (c) => {
        inserted.push(c);
        f.checks.set(c.id, { ...c, status: 'queued', mode: null, error: null, model: null, tokensIn: null, tokensOut: null, finishedAt: null });
      },
    },
    jira: f.deps.jira,
    llm: f.deps.llm,
  };
  return { f, ports, inserted };
}

describe('check-text-claims', () => {
  it('gives the same verdicts, reasons and wording as the page check', async () => {
    const { f, ports } = textPorts({ llm: ai });
    const r = await checkText(ports, { text: COPY }, actor);
    expect(r.summary).toBe('3 not supported, 2 need attention, 2 supported');
    expect(r.mode).toBe('ai');

    const page = makeFakes({ llm: ai });
    await runCheck(page.deps, page.addCheck(), NOW);
    const key = (c: { claim: string; verdict: string; reason: string; suggested?: string }) => `${c.claim}|${c.verdict}|${c.reason}|${c.suggested ?? ''}`;
    const { verdictLabels } = await import('../src/copy/strings');
    const want = [...page.claims.values()].map((c) => key({ claim: c.claimText, verdict: verdictLabels[c.verdict], reason: c.reason, suggested: c.rewrite ?? undefined }));
    expect(r.claims!.map((c) => key(c as Parameters<typeof key>[0])).sort()).toEqual(want.sort());
    expect(f.claims.size).toBe(0); // nothing is written but the check row
    expect(f.calls.events).toEqual([]);
  });

  it('records a text check with its tokens and without the text', async () => {
    const { f, ports, inserted } = textPorts({ llm: ai });
    await checkText(ports, { text: COPY }, actor);
    expect(inserted).toEqual([expect.objectContaining({ contentId: 'text', contentKind: 'text', flatJson: null, requestedBy: 'user-1' })]);
    expect(f.checks.get('text-check')).toMatchObject({ status: 'done', mode: 'ai', tokensIn: 900, tokensOut: 300, model: 'claude-haiku-5-5' });
  });

  it('runs a basic check without calling the model once the daily cap is reached', async () => {
    const { f, ports } = textPorts({ llm: ai, aiChecksToday: 5, settings: { daily_check_cap: '5' } });
    const r = await checkText(ports, { text: COPY }, actor);
    expect(f.calls.llm).toBe(0);
    expect(r.mode).toBe('basic');
    expect(JSON.parse(toJson(r)).note).toMatch(/^The daily limit of 5 AI checks was reached.*Not legal advice\.$/);
    expect(r.claims).toHaveLength(7);
    expect(f.checks.get('text-check')).toMatchObject({ status: 'done', mode: 'basic', tokensIn: null });
  });

  it('falls back to a basic check when the model fails', async () => {
    const { ports } = textPorts();
    const r = await checkText(ports, { text: COPY }, actor);
    expect(r.mode).toBe('basic');
    expect(r.notices).toEqual(['AI extraction was unavailable, so this was a basic check.']);
  });

  describe('a slow model', () => {
    afterEach(() => void vi.useRealTimers());
    it('is given up on in time to answer within the 25 s limit', async () => {
      vi.useFakeTimers();
      const { ports } = textPorts({ llm: () => new Promise(() => undefined) });
      const p = checkText(ports, { text: COPY }, actor);
      await vi.advanceTimersByTimeAsync(LLM_TIMEOUT_MS + 1);
      expect((await p).mode).toBe('basic');
      expect(LLM_TIMEOUT_MS).toBeLessThanOrEqual(15_000);
    });
  });

  it('checks the first 3,000 characters and says so', async () => {
    let sent = '';
    const { ports } = textPorts({
      llm: async (t) => {
        sent = t;
        return { claims: [], tokensIn: 1, tokensOut: 1 };
      },
    });
    const r = await checkText(ports, { text: `${'Plain words here. '.repeat(200)}Trusted by 500+ teams worldwide.` }, actor);
    expect(r.notices![0]).toBe('Only the first 3000 characters of this text were checked. Send the rest separately.');
    expect(sent).not.toContain('500+');
    expect(r.claims).toEqual([]);
  });

  it('never cuts a number or word in half', () => {
    expect(cutText('Trusted by 500 teams', 13)).toEqual({ text: 'Trusted by', truncated: true });
    expect(cutText('Trusted by 500 teams', 14)).toEqual({ text: 'Trusted by 500', truncated: true });
    expect(cutText('short', 10)).toEqual({ text: 'short', truncated: false });
    expect(cutText('x'.repeat(20), 10).text).toHaveLength(10);
  });

  it('joins hard-wrapped lines but keeps separate lines apart', () => {
    expect(flatFromText('Trusted by 500+\nteams worldwide.\n\nSmart Export\nAudit Log is live.').text).toBe('Trusted by 500+ teams worldwide.\n\nSmart Export\n\nAudit Log is live.');
  });

  it('asks for text when there is none, and records nothing', async () => {
    const { ports, inserted } = textPorts();
    for (const text of [undefined, '', '   ', 42]) expect((await checkText(ports, { text }, actor)).summary).toMatch(/^Send the marketing copy/);
    expect(inserted).toEqual([]);
  });

  it('applies the markets asked for, and reports ones it has no rules for', async () => {
    const verdict = async (regions?: string) => {
      const r = await checkText(textPorts().ports, { text: 'Built on our carbon-neutral cloud.', regions }, actor);
      return [r.claims![0].verdict, r.notices!.filter((n) => n.includes('no rules'))[0]];
    };
    expect(await verdict()).toEqual(['Restricted wording (EU)', undefined]);
    expect((await verdict('US'))[0]).not.toBe('Restricted wording (EU)');
    expect(await verdict('UK')).toEqual(['Restricted wording (EU)', 'There are no rules for UK here; checked with EU + US rules.']);
    expect(pickRegions('us, eu', ['EU'])).toEqual({ regions: ['EU', 'US'], unknown: [] });
    expect(pickRegions(7, ['EU'])).toEqual({ regions: ['EU'], unknown: [] });
  });

  it('still answers, and says so, when Jira cannot be read', async () => {
    const { ports } = textPorts();
    const down = async () => {
      throw new Error('Jira 403');
    };
    const r = await checkText({ ...ports, jira: { ...ports.jira, listEpicSubjects: down, searchCandidates: down } }, { text: COPY }, actor);
    expect(r.notices).toContain("Jira couldn't be read for this person, so claims about releases show less evidence than there may be.");
    const by = (t: string) => r.claims!.find((c) => c.claim.includes(t))!;
    expect(by('available now').verdict).toBe('No evidence found');
    expect(by('500+').verdict).toBe('Contradicted by evidence');
  });

  it('lets the consent request through and closes the check', async () => {
    const { f, ports } = textPorts();
    const ask = async () => {
      throw consent();
    };
    await expect(checkText({ ...ports, jira: { ...ports.jira, searchCandidates: ask } }, { text: COPY }, actor)).rejects.toThrow('Authentication Required');
    expect(f.checks.get('text-check')!.status).toBe('failed');
  });

  it('keeps the tokens of a model call whose check then failed, so it counts towards the cap', async () => {
    const { f, ports } = textPorts({ llm: ai });
    const ask = async () => {
      throw consent();
    };
    await expect(checkText({ ...ports, jira: { ...ports.jira, searchCandidates: ask } }, { text: COPY }, actor)).rejects.toThrow();
    expect(f.checks.get('text-check')).toMatchObject({ status: 'failed', mode: 'ai', tokensIn: 900, tokensOut: 300 });
  });

  describe('approved wording', () => {
    const library: LibraryEntry[] = [
      { id: 'lib-1', canonicalText: 'Audit Log is now live for every workspace.', claimType: 'availability', bindings: [{ refKind: 'jira_issue', refId: '20002' }], status: 'approved', approvedBy: 'acc-9', approvedAt: '2026-12-19T10:00:00.000Z' },
    ];
    it('is recognised, without naming the approver by account id', async () => {
      const r = await checkText(textPorts({ library }).ports, { text: library[0].canonicalText }, actor);
      expect(r.claims![0]).toMatchObject({ verdict: 'Supported', status: 'Legal approved this wording on 19 Dec 2026' });
      expect(toJson(r)).not.toContain('acc-9');
    });
    it('bound to a work item this person cannot see: says that, and gives no details', async () => {
      const { ports } = textPorts({ library });
      const hidden = { ...ports.jira, searchCandidates: async () => [], getItems: async () => [], getProjectVersions: async () => [], getVersionsByIds: async () => [] };
      const r = await checkText({ ...ports, jira: hidden }, { text: library[0].canonicalText }, actor);
      expect(r.claims![0].verdict).toBe('No evidence found');
      expect(r.claims![0].reason).toMatch(/can't view/);
      expect(r.claims![0].evidence).toContainEqual({ source: 'jira', label: "Evidence in a project you can't view.", value: '', asOf: null, url: null });
      expect(toJson(r)).not.toContain('ACME-');
    });
  });
});

describe('get-page-claims', () => {
  it('returns the stored check in panel order', async () => {
    const t = makeFlow();
    await t.checked();
    const r = await getPageClaims(t.ports, {}, '100');
    expect(r.summary).toBe('3 not supported, 2 need attention, 2 supported');
    expect(r.claims!.slice(0, 3).every((c) => ['Contradicted by evidence', 'Restricted wording (EU)'].includes(c.verdict!))).toBe(true);
    expect(r.claims![0].id).toBeTruthy();
    expect(t.log.enqueued).toEqual([]); // it never starts a check
  });
  it('masks evidence the person cannot see, like the panel', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.hiddenIssues.add('20001');
    const c = (await getPageClaims(t.ports, { pageId: '100' }, null)).claims!.find((x) => x.claim.startsWith('Smart Export is available'))!;
    expect(c.reason).toBe("Based on evidence in a project you can't view.");
    expect(c).not.toHaveProperty('suggested');
    expect(JSON.stringify(c)).not.toContain('ACME-1');
  });
  it('says when a page was never checked, changed since, or cannot be read', async () => {
    const t = makeFlow();
    expect((await getPageClaims(t.ports, {}, '100')).summary).toBe('Not checked yet; open Check claims on the page.');
    await t.checked();
    t.page.version++;
    expect((await getPageClaims(t.ports, {}, '100')).notices![0]).toMatch(/^This page changed after the last check/);
    t.env.pageVisible = false;
    const r = await getPageClaims(t.ports, {}, '100');
    expect(r.summary).toMatch(/couldn't be read/);
    expect(r.claims).toBeUndefined();
  });
  it('uses the page the person is on unless a usable id or link is given', () => {
    expect(pickPage('123', '100')).toBe('123');
    expect(pickPage('https://x.atlassian.net/wiki/spaces/MD/pages/456/Launch', '100')).toBe('456');
    expect(pickPage('this page', '100')).toBe('100');
    expect(pickPage(undefined, 100)).toBe('100');
    expect(pickPage("1' OR 1=1", null)).toBeNull();
  });
  it('asks for a page when there is none', async () => {
    expect((await getPageClaims(makeFlow().ports, {}, undefined)).summary).toMatch(/^Open a Confluence page first/);
  });
});

describe('find-evidence', () => {
  const ports = (state: 'initial' | 'released' = 'initial') => {
    const p = acmeState(state);
    const f = makeFakes({ state });
    return {
      now: () => NOW,
      store: f.deps.store,
      jira: {
        searchCandidates: async (s: string) => searchJira(s, p.items),
        getVersionsByIds: async (ids: string[]) => p.versions.filter((v) => ids.includes(v.id)),
        searchVersions: async (q: string) => p.versions.filter((v) => v.name.toLowerCase().includes(q.toLowerCase())),
      },
    };
  };
  it('lists a work item with its release', async () => {
    const r = await findEvidence(ports(), { query: 'Smart Export' });
    expect(r.evidence!.slice(0, 2)).toEqual([
      expect.objectContaining({ source: 'jira', label: 'ACME-1 Smart Export', asOf: '2026-12-20' }),
      expect.objectContaining({ source: 'jira', label: 'Acme 4.2', value: 'Not released; planned 12 Feb 2027' }),
    ]);
  });
  it('finds register entries by standard, and releases by name, once each', async () => {
    const soc = await findEvidence(ports(), { query: 'SOC 2' });
    expect(soc.evidence!.map((e) => e.label)).toEqual(['SOC 2 Type II report']);
    const v = await findEvidence(ports(), { query: 'Acme 4.1' });
    expect(v.evidence!.filter((e) => e.label === 'Acme 4.1')).toHaveLength(1);
  });
  it('says what evidence could look like when nothing matches', async () => {
    const r = await findEvidence(ports(), { query: 'HIPAA' });
    expect(r.evidence).toEqual([]);
    expect(r.summary).toMatch(/^Nothing on file matches 'HIPAA'/);
  });
  it('needs a subject, and copes without Jira', async () => {
    expect((await findEvidence(ports(), {})).summary).toMatch(/^Name a feature/);
    const p = ports();
    const r = await findEvidence({ ...p, jira: { ...p.jira, searchCandidates: async () => Promise.reject(new Error('403')) } }, { query: 'SOC 2' });
    expect(r.evidence).toHaveLength(1);
    expect(r.notices).toHaveLength(1);
  });
});

describe('list-approved-claims', () => {
  const entry = (id: string, text: string, o: Partial<LibraryEntry> = {}): LibraryEntry => ({ id, canonicalText: text, claimType: 'timing', bindings: [], status: 'approved', approvedBy: 'acc-9', approvedAt: '2026-12-19T10:00:00.000Z', ...o });
  const library = [
    entry('a', 'Smart Export is coming in February 2027.', { bindings: [{ refKind: 'jira_issue', refId: '20001' }] }),
    entry('b', 'Acme Notes has a SOC 2 Type II report from an independent auditor.', { claimType: 'security' }),
    entry('c', 'Old wording', { status: 'retired' }),
  ];
  it('lists approved wording with its status, never retired wording or account ids', async () => {
    const r = await listApprovedClaims(makeLedger({ library }).ledger, {});
    expect(r.summary).toBe('2 approved claims');
    expect(r.claims![0]).toEqual({ claim: library[0].canonicalText, type: 'timing', status: 'Not used on a page yet', approvedOn: '2026-12-19', evidence: [{ source: 'jira', label: '1 Jira item', value: '', asOf: null, url: null }] });
    expect(toJson(r)).not.toMatch(/acc-9|Old wording/);
  });
  it('filters by topic, or shows everything when nothing matches', async () => {
    const { ledger } = makeLedger({ library });
    expect((await listApprovedClaims(ledger, { topic: 'security' })).claims!.map((c) => c.type)).toEqual(['security']);
    const r = await listApprovedClaims(ledger, { topic: 'launch post' });
    expect(r.claims).toHaveLength(2);
    expect(r.summary).toBe("No approved claim mentions 'launch post'. Showing all 2.");
  });
  it('says when there are none', async () => {
    expect((await listApprovedClaims(makeLedger().ledger, {})).summary).toMatch(/^No approved claims yet/);
  });
});

describe('claims-at-risk', () => {
  it('puts the claim that changed after a release slip first, with what it was and why', async () => {
    const t = makeLedger({ oneEventLog: true });
    await t.checked();
    t.f.setState('moved');
    await reverifyClaims(t.f.deps, [...t.f.claims.keys()], '2026-12-20T10:00:00.000Z', 'app', 'jira');
    const r = await claimsAtRisk(t.ledger, {});
    expect(r.claims![0]).toMatchObject({
      claim: 'Smart Export is coming in February.', verdict: 'Contradicted by evidence', previousVerdict: 'Supported', changedOn: '2026-12-20',
      changedBecause: 'a linked Jira work item or release changed', page: { title: 'Acme Notes launch copy (sample)' },
    });
    expect(r.claims!.slice(1).every((c) => c.previousVerdict === undefined)).toBe(true);
    expect(r.claims!.some((c) => c.verdict === 'Supported')).toBe(false);
  });
  it('respects the limit and says how many there are', async () => {
    const t = makeLedger();
    await t.checked();
    const r = await claimsAtRisk(t.ledger, { limit: 2 });
    expect(r.claims).toHaveLength(2);
    expect(r.notices).toEqual(['Showing the 2 most recently changed of 5.']);
    expect([undefined, 'x', 0, -3, 2.9, '5', 999].map(pickLimit)).toEqual([20, 20, 20, 20, 2, 5, 50]);
  });
  it('shows nothing about pages the person cannot see', async () => {
    const t = makeLedger();
    await t.checked();
    t.env.pageVisible = false;
    expect(await claimsAtRisk(t.ledger, {})).toEqual({ summary: 'Nothing at risk on the pages you can see.', claims: [] });
  });
});

describe('send-claim-to-legal', () => {
  it('creates the work item for a claim from a page check', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText('Trusted by 500+ teams worldwide.').id;
    expect(await sendClaimToLegal(t.ports, { claimId: id, note: 'Please check' }, actor)).toEqual({ summary: 'Sent to legal as LEG-1.', issue: 'LEG-1' });
    expect(t.log.legal).toHaveLength(1);
    expect((await sendClaimToLegal(t.ports, { claimId: id }, actor)).summary).toMatch(/already with legal/);
    expect(t.log.legal).toHaveLength(1);
  });
  it('explains that a claim from a text check has to be on a page first', async () => {
    const t = makeFlow();
    for (const claimId of ['c1', '', undefined]) expect((await sendClaimToLegal(t.ports, { claimId }, actor)).summary).toMatch(/^Only claims checked on a Confluence page/);
    expect((await sendClaimToLegal(t.ports, { claimId: 'made-up' }, actor)).summary).toMatch(/no longer on file/);
    expect(t.log.legal).toEqual([]);
  });
});
