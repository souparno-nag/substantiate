import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { assertParameterised, limitTo, placeholders } from '../src/data/guard';

// Every data function is run against a recording stand-in for src/data/sql.ts that applies the same guard
// (one statement, placeholders match parameters) and replays canned rows.
const calls: Array<{ statement: string; params: unknown[] }> = [];
let canned: unknown[] = [];
vi.mock('../src/data/sql', () => ({
  query: async (statement: string, params: unknown[] = []) => {
    assertParameterised(statement, params);
    calls.push({ statement, params });
    return canned;
  },
  exec: async (statement: string, params: unknown[] = []) => {
    assertParameterised(statement, params);
    calls.push({ statement, params });
    return 1;
  },
}));

import * as checks from '../src/data/checks';
import * as claims from '../src/data/claims';
import * as bindings from '../src/data/bindings';
import * as events from '../src/data/events';
import * as library from '../src/data/library';
import * as evidence from '../src/data/evidence';
import * as settings from '../src/data/settings';
import type { ClaimRecord } from '../src/shared/records';

const claim: ClaimRecord = {
  id: 'c', contentId: '1', contentVersion: 2, checkId: 'k', claimHash: 'h', sentence: 's', claimText: 't', anchorText: 'a', matchIndex: 0, matchCount: 1,
  claimType: 'availability', subject: 'x', factsJson: '{}', verdict: 'supported', reason: 'r', evidenceJson: null, rewrite: null, libraryId: null,
  inlineCommentId: null, state: 'open', legalIssueKey: null, checkedAt: '2026-12-20T10:00:00.000Z', verdictChangedAt: null,
};
const NOW = '2026-12-20T10:00:00.000Z';

beforeEach(() => {
  calls.length = 0;
  canned = [];
});

describe('guard', () => {
  it('rejects several statements and mismatched parameters', () => {
    expect(() => assertParameterised('SELECT 1; SELECT 2', [])).toThrow();
    expect(() => assertParameterised('SELECT * FROM t WHERE a = ?', [])).toThrow();
    expect(() => assertParameterised('SELECT * FROM t WHERE a = ?', [1, 2])).toThrow();
    expect(() => assertParameterised('SELECT * FROM t WHERE a = ?;', [1])).not.toThrow();
  });
  it('builds IN placeholders', () => expect(placeholders(3)).toBe('?, ?, ?'));
});

describe('Forge SQL refuses a bound LIMIT (At risk and Activity failed on the site)', () => {
  it('the guard rejects it, as the platform does', () => {
    expect(() => assertParameterised('SELECT * FROM events ORDER BY at DESC LIMIT ?', [100])).toThrow(/LIMIT/);
    expect(() => assertParameterised('SELECT * FROM t LIMIT 10 OFFSET ?', [5])).toThrow(/LIMIT/);
    expect(() => assertParameterised('SELECT * FROM t WHERE a = ? LIMIT 10', [1])).not.toThrow();
  });
  it('limitTo only lets a whole number in range into the statement', () => {
    expect(limitTo(200)).toBe('LIMIT 200');
    for (const bad of [0, -1, 1.5, 5001, Number.NaN, '1; DROP TABLE claims' as unknown as number]) expect(() => limitTo(bad), String(bad)).toThrow();
  });
  it('At risk reads claims without one', async () => {
    await claims.listAtRisk(200);
    expect(calls[0].statement).toMatch(/LIMIT 200$/);
    expect(calls[0].params).toEqual([]);
  });
  it('Activity reads events without one', async () => {
    await events.listEvents(100);
    expect(calls[0].statement).toMatch(/LIMIT 100$/);
    expect(calls[0].params).toEqual([]);
  });
  it('the register re-match (evidence save) reads claims without one', async () => {
    await claims.listClaimsForRematch();
    expect(calls[0].statement).toMatch(/LIMIT 200$/);
    expect(calls[0].params).toEqual(['']);
  });
});

describe('data layer statements (parameter counts are checked by the guard)', () => {
  it('checks', async () => {
    await checks.insertCheck({ id: 'k', contentId: '1', contentKind: 'page', contentVersion: 3, flatJson: '{}', requestedBy: 'u', ownerIds: 'o', startedAt: NOW });
    await checks.getCheck('k');
    await checks.latestCheck('1');
    await checks.latestDoneCheck('1');
    await checks.markRunning('k');
    await checks.finishCheck('k', { status: 'done', mode: 'ai', error: null, model: 'm', tokensIn: 1, tokensOut: 2, finishedAt: NOW });
    await checks.setCheckVersion('k', 4);
    await checks.getCheckOwners(['a', 'b']);
    await checks.getCheckTimes(['a', 'b']);
    expect((await checks.getCheckOwners([])).size).toBe(0);
    canned = [{ n: '3' }];
    expect(await checks.countAiChecksSince(NOW)).toBe(3);
    expect(calls.find((c) => c.statement.startsWith('UPDATE checks SET status = ?, mode'))!.statement).toContain('flat_json = NULL');
  });
  it('claims', async () => {
    await claims.listClaims('1');
    await claims.getClaim('c');
    await claims.getClaims(['a', 'b']);
    expect(await claims.getClaims([])).toEqual([]);
    await claims.insertClaim(claim);
    await claims.refreshClaim(claim);
    await claims.updateVerdict('c', { verdict: 'stale', reason: 'r', evidenceJson: null, rewrite: null, checkedAt: NOW, verdictChangedAt: NOW });
    await claims.setState('c', 'dismissed');
    await claims.setState('c', 'with_legal', 'LEG-1');
    await claims.setInlineComment('c', 'failed');
    await claims.setContentVersion('1', 5);
    await claims.deleteClaims(['a', 'b', 'c']);
    await claims.deleteClaims([]);
    await claims.listAtRisk(50);
    await claims.listByLibraryIds(['l1']);
    await claims.listClaimsForRematch();
    expect(await claims.listByLibraryIds([])).toEqual([]);
    expect(calls.some((c) => c.statement.includes('SELECT * FROM claims WHERE id IN (?, ?)'))).toBe(true);
  });
  it('refreshing a claim never overwrites its state, legal key or pinned comment', async () => {
    await claims.refreshClaim(claim);
    const s = calls[0].statement;
    for (const col of ['state =', 'legal_issue_key =', 'inline_comment_id =']) expect(s).not.toContain(col);
  });
  it('bindings, events, library, evidence, settings', async () => {
    await bindings.listBindings('c');
    await bindings.listBindingsFor(['a']);
    await bindings.replaceBindings('c', [
      { refKind: 'jira_issue', refId: '1', source: 'auto' },
      { refKind: 'jira_issue', refId: '1', source: 'user' },
    ]);
    expect(calls.filter((c) => c.statement.startsWith('INSERT INTO bindings'))).toHaveLength(1);
    await bindings.deleteBindingsFor(['c']);
    await bindings.claimIdsByRef('jira_version', '9');
    await events.insertEvent({ at: NOW, kind: 'check_done', claimId: null, contentId: '1', detail: { a: 1 }, actor: 'app' });
    await events.listEvents(100);
    canned = [{ kind: 'settings_changed', total: '2', site_wide: '2' }];
    expect(await events.countEventsByKind()).toEqual([{ kind: 'settings_changed', total: 2, siteWide: 2 }]);
    canned = [{ detail_json: JSON.stringify({ checkId: 'k', claims: 1, mode: 'ai', basicReason: null, cap: null, truncatedAt: null }) }];
    expect((await events.checkDoneDetail('1', 'k'))?.claims).toBe(1);
    await library.listApproved();
    await library.listLibrary();
    await evidence.listEvidence();
    await evidence.getEvidenceByIds(['a', 'b']);
    await evidence.getEvidence('a');
    await evidence.insertEvidence({ kind: 'metric', claimType: 'social_proof', title: 't' }, NOW);
    await evidence.updateEvidence('a', { kind: 'metric', claimType: 'social_proof', title: 't' }, NOW);
    await evidence.findEvidenceIdByTitle('t');
    await evidence.deleteEvidenceById('a');
    canned = [{ k: 'regions', v: 'US' }];
    expect((await settings.loadSettings()).regions).toEqual(['US']);
    expect(calls.length).toBeGreaterThan(15);
  });
});

describe('legal loop reads and writes', () => {
  it('decides only a waiting claim, and stores approvals with their bindings', async () => {
    await claims.decideClaim('c', 'approved_rewrite', null);
    expect(calls[0].statement).toContain("AND state = 'with_legal'");
    await claims.listWithLegal();
    await claims.reopenClaim('c');
    await library.insertApproval({ id: 'l', canonicalText: 't', claimType: 'timing', subject: null, bindings: [{ refKind: 'jira_issue', refId: '1' }], approvedBy: 'u', approvedAt: NOW, legalIssueKey: 'LEG-1', notes: null });
    expect(calls[3].params).toEqual(['l', 't', 'timing', null, '[{"ref_kind":"jira_issue","ref_id":"1"}]', 'u', '2026-12-20 10:00:00', 'LEG-1', null]);
    expect(await library.retireApproval('l')).toBe(true);
    expect(await library.getLibraryByLegalKeys([])).toEqual([]);
    await library.getLibraryByLegalKeys(['LEG-1']);
    canned = [{ id: 'e', at: '2026-12-20 10:00:00', kind: 'approved', detail_json: '{"issue":"LEG-1"}' }];
    expect((await events.listDecisions('c'))[0].detail).toEqual({ issue: 'LEG-1' });
  });
});

describe('tripwire reads and writes', () => {
  it('the sweep reads every claim with bound evidence that is still on a page', async () => {
    canned = [{ id: 'a' }, { id: 'b' }];
    expect(await claims.listTripwireClaimIds()).toEqual(['a', 'b']);
    expect(calls).toHaveLength(1);
    expect(calls[0].statement).toContain("c.state NOT IN ('fixed', 'dismissed')");
    expect(calls[0].statement).toContain("b.ref_kind IN ('jira_issue', 'jira_version', 'evidence')");
    expect(calls[0].statement).toMatch(/LIMIT 300$/);
  });
  it('a full page asks for the next one after the last id', async () => {
    canned = Array.from({ length: 300 }, (_, i) => ({ id: `id${String(i).padStart(3, '0')}` }));
    await claims.listTripwireClaimIds(600);
    expect(calls.map((c) => c.params)).toEqual([[''], ['id299']]);
  });
  it('touches the check time only, and reads a page’s notices', async () => {
    await claims.touchChecked([], NOW);
    expect(calls).toHaveLength(0);
    await claims.touchChecked(['a', 'b'], NOW);
    expect(calls[0].statement).toBe('UPDATE claims SET checked_at = ? WHERE id IN (?, ?)');
    await events.listNoticeEvents('1', NOW);
    expect(calls[1].params).toEqual(['2026-12-20 10:00:00', '1']);
    canned = [{ content_id: '1' }];
    expect(await events.pagesWithChanges(NOW)).toEqual(['1']);
  });
});

describe('only src/data/sql.ts talks to SQL', () => {
  it('no other file calls sql.prepare', () => {
    for (const f of readdirSync('src/data')) {
      if (f === 'sql.ts') continue;
      expect(readFileSync(`src/data/${f}`, 'utf8'), f).not.toMatch(/sql\.prepare/);
    }
  });
  it('nothing outside src/data imports @forge/sql', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
    for (const f of walk('src').filter((x) => /\.tsx?$/.test(x) && !x.startsWith('src/data/'))) expect(readFileSync(f, 'utf8'), f).not.toContain('@forge/sql');
  });
});

describe('register dates are calendar dates', () => {
  it('are read as YYYY-MM-DD text, so no time zone can move them', async () => {
    const { evidenceFromRow } = await import('../src/data/mappers');
    await evidence.listEvidence();
    await evidence.getEvidenceByIds(['a']);
    for (const c of calls) expect(c.statement).toContain("DATE_FORMAT(as_of, '%Y-%m-%d') AS as_of_day, DATE_FORMAT(valid_until, '%Y-%m-%d') AS valid_until_day");
    // What the site's driver gave for 10 Dec and 8 Jul: midnight in a zone ahead of UTC, as a UTC time the day before.
    const row = { id: 'e', kind: 'certificate', claim_type: 'security', title: 'T', as_of: '2026-12-09T18:30:00.000Z', valid_until: new Date('2027-07-07T18:30:00.000Z'), as_of_day: '2026-12-10', valid_until_day: '2027-07-08' };
    expect(evidenceFromRow(row)).toMatchObject({ asOf: '2026-12-10', validUntil: '2027-07-08' });
    expect(evidenceFromRow({ ...row, as_of: null, as_of_day: null, valid_until: null, valid_until_day: null })).toMatchObject({ asOf: null, validUntil: null });
  });
});
