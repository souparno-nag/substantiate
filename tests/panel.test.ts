import { describe, expect, it } from 'vitest';
import { annotateLines, buildCard, buildPanel, packEvidence, parseEvidence, sortCards, splitResolved, summariseCards } from '../src/shared/panel';
import type { StoredLine } from '../src/shared/panel';
import type { ClaimRecord, CheckRecord } from '../src/shared/records';
import type { Bundle } from '../src/engine/types';

const claim = (o: Partial<ClaimRecord> & { id: string }): ClaimRecord => ({
  contentId: '1', contentVersion: 3, checkId: 'c1', claimHash: o.id, sentence: 's', claimText: 'Smart Export is available now on all plans.',
  anchorText: 'Smart Export is available now on all plans.', matchIndex: 0, matchCount: 1, claimType: 'availability', subject: 'Smart Export',
  factsJson: JSON.stringify({ position: 0 }), verdict: 'contradicted', reason: 'Release Acme 4.2 isn\'t released yet; it\'s planned for 12 Feb 2027.',
  evidenceJson: null, rewrite: 'Smart Export is coming in February 2027.', libraryId: null, inlineCommentId: null, state: 'open', legalIssueKey: null,
  checkedAt: '2026-12-20T10:00:00.000Z', verdictChangedAt: null, ...o,
});
const jiraLine = (id: string, projectKey: string, label = 'ACME-1 Smart Export'): StoredLine => ({
  source: 'jira', label, value: 'Status: In Progress', asOf: '2026-12-20', url: 'https://x/browse/ACME-1', ref: { kind: 'jira_issue', id, projectKey },
});
const regLine: StoredLine = { source: 'register', label: 'Export speed benchmark', value: '2.1× on v3.8', asOf: '2025-10-20', url: null };
const withLines = (lines: StoredLine[], o: Partial<ClaimRecord> = {}) => claim({ id: 'a', evidenceJson: packEvidence(lines), ...o });
const everything = { issueIds: new Set(['10']), projectKeys: new Set(['ACME']) };

describe('card building', () => {
  it('carries verdict label, group, lozenge, icon and type label', () => {
    const c = buildCard(withLines([regLine]), null);
    expect(c).toMatchObject({ verdictLabel: 'Contradicted by evidence', group: 'not_supported', lozenge: 'removed', icon: 'cross', typeLabel: 'Availability' });
  });
  it('offers Apply wording only when the whole claim is one anchor and a rewrite exists', () => {
    expect(buildCard(withLines([regLine]), null).canApply).toBe(true);
    expect(buildCard(withLines([regLine], { anchorText: 'Smart Export is available' }), null).canApply).toBe(false);
    expect(buildCard(withLines([regLine], { rewrite: null }), null).canApply).toBe(false);
    expect(buildCard(withLines([regLine], { state: 'fixed' }), null).canApply).toBe(false);
  });
  it('offers Pin comment only with an anchor and no comment yet; "failed" is shown as a tag', () => {
    expect(buildCard(withLines([]), null).canPin).toBe(true);
    expect(buildCard(withLines([], { anchorText: null }), null).canPin).toBe(false);
    const pinned = buildCard(withLines([], { inlineCommentId: '99' }), null);
    expect(pinned).toMatchObject({ canPin: false, pinned: true, pinFailed: false });
    expect(buildCard(withLines([], { inlineCommentId: 'failed' }), null)).toMatchObject({ canPin: false, pinned: false, pinFailed: true });
  });
  it('keeps the evidence suggestion', () => {
    const c = claim({ id: 'a', evidenceJson: packEvidence([], "Consider a specific, verified fact instead: 'x'.") });
    expect(buildCard(c, null).suggestion).toContain('Consider a specific');
  });
  it('survives broken stored JSON', () => {
    const c = buildCard(claim({ id: 'a', evidenceJson: '{nope', factsJson: '{nope' }), null);
    expect(c.lines).toEqual([]);
    expect(c.position).toBe(0);
  });
});

describe('visibility masking (brief 7.3; reason also replaced, verdict stays)', () => {
  const lines = [jiraLine('10', 'ACME'), jiraLine('11', 'SEC', 'SEC-9 Secret thing'), regLine];
  it('when every line is visible nothing changes', () => {
    const c = buildCard(withLines(lines), { issueIds: new Set(['10', '11']), projectKeys: new Set(['ACME', 'SEC']) });
    expect(c.hasHidden).toBe(false);
    expect(c.reason).toContain('Acme 4.2');
    expect(c.lines.every((l) => !l.hidden)).toBe(true);
    expect(c.rewrite).not.toBeNull();
  });
  it('a hidden Jira item masks its line, replaces the reason and withholds the wording; the verdict stays', () => {
    const c = buildCard(withLines(lines), everything);
    expect(c.hasHidden).toBe(true);
    expect(c.verdict).toBe('contradicted');
    expect(c.verdictLabel).toBe('Contradicted by evidence');
    expect(c.reason).toBe("Based on evidence in a project you can't view.");
    expect(c.rewrite).toBeNull();
    expect(c.canApply).toBe(false);
    const hidden = c.lines.filter((l) => l.hidden);
    expect(hidden).toHaveLength(1);
    expect(hidden[0]).toMatchObject({ label: "Evidence in a project you can't view.", value: '', url: null, asOf: null });
    expect(JSON.stringify(c)).not.toContain('SEC-9');
    expect(JSON.stringify(c)).not.toContain('Acme 4.2');
  });
  it('a version line is hidden by its project', () => {
    const v: StoredLine = { source: 'jira', label: 'Acme 4.2', value: 'Not released; planned 12 Feb 2027', asOf: '2026-12-20', url: null, ref: { kind: 'jira_version', id: '5', projectKey: 'SEC' } };
    const c = buildCard(withLines([jiraLine('10', 'ACME'), v]), everything);
    expect(c.hasHidden).toBe(true);
    expect(c.lines[1].hidden).toBe(true);
    expect(c.lines[0].hidden).toBe(false);
  });
  it('register and library lines are never hidden', () => {
    const c = buildCard(withLines([regLine]), { issueIds: new Set(), projectKeys: new Set() });
    expect(c.hasHidden).toBe(false);
  });
});

describe('annotating stored lines from the bundle', () => {
  it('tags Jira issue and version lines with their ids and project', () => {
    const bundle: Bundle = {
      jiraItems: [{ id: '10', key: 'ACME-1', summary: 'Smart Export', issueType: 'Epic', projectKey: 'ACME', statusName: 'In Progress', statusCategory: 'indeterminate', resolutionDate: null, fixVersionIds: ['5'] }],
      versions: [{ id: '5', name: 'Acme 4.2', projectKey: 'ACME', released: false, releaseDate: '2027-02-12' }],
      register: [],
    };
    const out = annotateLines(
      [
        { source: 'jira', label: 'ACME-1 Smart Export', value: 'x', asOf: null, url: null },
        { source: 'jira', label: 'Acme 4.2', value: 'y', asOf: null, url: null },
        regLine,
      ],
      bundle,
    );
    expect(out[0].ref).toEqual({ kind: 'jira_issue', id: '10', projectKey: 'ACME' });
    expect(out[1].ref).toEqual({ kind: 'jira_version', id: '5', projectKey: 'ACME' });
    expect(out[2].ref).toBeUndefined();
  });
  it('round-trips packed evidence', () => {
    expect(parseEvidence(packEvidence([regLine], 'hint'))).toEqual({ lines: [regLine], suggestion: 'hint' });
    expect(parseEvidence(null)).toEqual({ lines: [] });
  });
});

describe('ordering, summary and the resolved split', () => {
  const cards = [
    buildCard(claim({ id: 'a', verdict: 'supported', factsJson: JSON.stringify({ position: 5 }) }), null),
    buildCard(claim({ id: 'b', verdict: 'stale', factsJson: JSON.stringify({ position: 1 }) }), null),
    buildCard(claim({ id: 'c', verdict: 'no_evidence', factsJson: JSON.stringify({ position: 9 }) }), null),
    buildCard(claim({ id: 'd', verdict: 'restricted', factsJson: JSON.stringify({ position: 2 }) }), null),
    buildCard(claim({ id: 'e', verdict: 'supported', factsJson: JSON.stringify({ position: 0 }) }), null),
    buildCard(claim({ id: 'f', verdict: 'contradicted', state: 'dismissed', factsJson: JSON.stringify({ position: 3 }) }), null),
  ];
  it('Not supported, then Need attention, then Supported, each by page position', () => {
    const { active } = splitResolved(cards);
    expect(sortCards(active).map((c) => c.id)).toEqual(['d', 'c', 'b', 'e', 'a']);
  });
  it('fixed and dismissed claims leave the counts', () => {
    const { active, resolved } = splitResolved(cards);
    expect(resolved.map((c) => c.id)).toEqual(['f']);
    expect(summariseCards(active)).toEqual({ ok: 2, attention: 1, not_supported: 2 });
  });
  it('legal states stay in the active list', () => {
    const c = buildCard(claim({ id: 'g', state: 'with_legal', legalIssueKey: 'LEG-1' }), null);
    expect(splitResolved([c]).active).toHaveLength(1);
    expect(c.legalIssueKey).toBe('LEG-1');
  });
});

describe('panel payload', () => {
  const check = (o: Partial<CheckRecord> = {}): CheckRecord => ({
    id: 'c1', contentId: '1', contentKind: 'page', contentVersion: 3, flatJson: null, status: 'done', mode: 'ai', error: null, requestedBy: null,
    ownerIds: null, model: null, tokensIn: null, tokensOut: null, startedAt: '2026-12-20T09:59:00.000Z', finishedAt: '2026-12-20T10:00:00.000Z', ...o,
  });
  const base = { pageId: '1', pageTitle: 'T', detail: null, cards: [], regions: ['EU', 'US'], canLegal: true, now: '2026-12-20T12:00:00.000Z' };
  it('flags a changed page only for a finished check with a different version', () => {
    expect(buildPanel({ ...base, check: check(), pageVersion: 4 }).pageChanged).toBe(true);
    expect(buildPanel({ ...base, check: check(), pageVersion: 3 }).pageChanged).toBe(false);
    expect(buildPanel({ ...base, check: check({ status: 'running' }), pageVersion: 4 }).pageChanged).toBe(false);
    expect(buildPanel({ ...base, check: null, pageVersion: 4 }).pageChanged).toBe(false);
  });
  it('passes the stored check details through', () => {
    const p = buildPanel({ ...base, check: check({ mode: 'basic' }), pageVersion: 3, detail: { checkId: 'c1', claims: 0, mode: 'basic', basicReason: 'cap', cap: 200, truncatedAt: 20000 } });
    expect(p).toMatchObject({ basicReason: 'cap', cap: 200, truncatedAt: 20000 });
  });
});
