import { describe, expect, it } from 'vitest';
import { bindClaim, bundleFromBindings, chooseJiraCandidate, jaccard, registerMatches, tokens } from '../src/engine/bind';
import { flattenAdf } from '../src/engine/adf';
import { extractClaims } from '../src/engine/extract';
import { acmeState } from './fixtures/bundles';
import { item, mkClaim, reg } from './helpers/make';
import type { LibraryEntry } from '../src/engine/types';

const pool = acmeState('initial');
const avail = mkClaim('availability', 'Smart Export is available now on all plans.', 'Smart Export');

describe('tokens and Jaccard', () => {
  it('stems simple plurals so "Exports" matches "Export speed"', () => {
    expect(tokens('Exports')).toEqual(['export']);
    expect(jaccard('Exports', 'export speed')).toBe(0.5);
    expect(jaccard('Exports', 'billing')).toBe(0);
    expect(tokens('the speed of our exports')).toEqual(['speed', 'export']);
  });
});

describe('Jira candidate choice (10.3 step 3)', () => {
  const a = item({ id: 'a', summary: 'Smart Export', issueType: 'Epic' });
  const b = item({ id: 'b', summary: 'Smart Export v2 spike', issueType: 'Task' });
  const c = item({ id: 'c', summary: 'smart export', issueType: 'Task' });
  it('prefers an exact summary match (case-insensitive), then an Epic, then the single result', () => {
    expect(chooseJiraCandidate('Smart Export', [b, a]).item?.id).toBe('a');
    expect(chooseJiraCandidate('smart export', [b, c]).item?.id).toBe('c');
    expect(chooseJiraCandidate('Smart', [b]).item?.id).toBe('b');
  });
  it('several equal candidates: no binding', () => {
    expect(chooseJiraCandidate('Smart', [b, c])).toEqual({ item: null, ambiguous: true });
    expect(chooseJiraCandidate('Smart Export', [a, item({ id: 'd', summary: 'Smart Export', issueType: 'Epic' })]).ambiguous).toBe(true);
  });
  it('no candidates', () => expect(chooseJiraCandidate('x', [])).toEqual({ item: null, ambiguous: false }));
});

describe('bindClaim order', () => {
  it('1. user bindings win', () => {
    const r = bindClaim(avail, { priorUserBindings: [{ refKind: 'jira_issue', refId: '9', source: 'user' }], jiraCandidates: pool.items });
    expect(r.via).toBe('user');
    expect(r.bindings).toEqual([{ refKind: 'jira_issue', refId: '9', source: 'user' }]);
  });
  it('2. wording approved without evidence keeps the approval and still matches the register', () => {
    const teams = extractClaims(flattenAdf({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Trusted by 500+ teams worldwide.' }] }] }), { mode: 'basic', today: '2026-12-20' })[0];
    const bare: LibraryEntry = { id: 'L2', canonicalText: teams.claimText, claimType: 'social_proof', status: 'approved', bindings: [] };
    const r = bindClaim(teams, { library: [bare], register: acmeState('initial').register });
    expect(r.bindings.map((b) => `${b.refKind}:${b.refId}:${b.source}`)).toEqual(['library:L2:library', 'evidence:ev-teams:auto']);
  });

  it('2. the approved wording matches when it is the whole sentence around a shorter quote', () => {
    const lib: LibraryEntry = { id: 'L3', canonicalText: 'Smart Export is coming in February 2027.', claimType: 'timing', status: 'approved', bindings: [{ refKind: 'jira_issue', refId: '20001' }] };
    const claim = { ...avail, type: 'timing' as const, claimText: 'coming in February 2027', sentence: 'Smart Export is coming in February 2027.' };
    expect(bindClaim(claim, { library: [lib] }).via).toBe('library');
    expect(bindClaim({ ...claim, sentence: 'Smart Export is coming in February 2027 for everyone.' }, { library: [lib] }).via).toBe('none');
  });

  it('2. an approved library entry with the same normalised text', () => {
    const lib: LibraryEntry = {
      id: 'L1', canonicalText: 'Smart Export is AVAILABLE now, on all plans!', claimType: 'availability', status: 'approved',
      bindings: [{ refKind: 'jira_issue', refId: '20001' }],
    };
    const r = bindClaim(avail, { library: [lib], jiraCandidates: [] });
    expect(r.via).toBe('library');
    expect(r.bindings.map((b) => b.refKind)).toEqual(['jira_issue', 'library']);
    expect(bindClaim(avail, { library: [{ ...lib, status: 'retired' }] }).via).toBe('none');
  });
  it('3. Jira binds the work item and its fix versions', () => {
    const r = bindClaim(avail, { jiraCandidates: pool.items.slice(0, 1) });
    expect(r.via).toBe('jira');
    expect(r.bindings).toEqual([
      { refKind: 'jira_issue', refId: '20001', source: 'auto' },
      { refKind: 'jira_version', refId: '10041', source: 'auto' },
    ]);
  });
  it('ambiguous Jira results are returned as candidates, not bound', () => {
    const two = [item({ id: '1', summary: 'Smart Export A' }), item({ id: '2', summary: 'Smart Export B' })];
    const r = bindClaim(avail, { jiraCandidates: two });
    expect(r.bindings).toEqual([]);
    expect(r.candidates).toHaveLength(2);
    expect(r.via).toBe('none');
  });
  it('5. nothing binds', () => expect(bindClaim(mkClaim('security', 'x', 'SOC 2', { standard: 'SOC 2' }), {})).toEqual({ bindings: [], via: 'none', candidates: [] }));
});

describe('register matching (10.3 step 4)', () => {
  it('security by standard', () => {
    const r = registerMatches(mkClaim('security', 'x', 'SOC 2', { standard: 'SOC 2' }), pool.register);
    expect(r.map((e) => e.id)).toEqual(['ev-soc2']);
    expect(registerMatches(mkClaim('security', 'x', 'ISO 27001', { standard: 'ISO 27001' }), pool.register)).toEqual([]);
  });
  it('social proof only within the same unit family (teams / organisations / people / rating)', () => {
    const teams = pool.register.find((e) => e.id === 'ev-teams')!;
    const m = (valueUnit: string) => ({ ...teams, valueUnit });
    const claim = (word: string, family: 'teams' | 'organisations' | 'people') => mkClaim('social_proof', 'x', word, { unitFamily: family, unitWord: word });
    expect(registerMatches(claim('teams', 'teams'), pool.register).map((e) => e.id)).toEqual(['ev-teams']);
    expect(registerMatches(claim('workspaces', 'teams'), pool.register).map((e) => e.id)).toEqual(['ev-teams']);
    // a claim about users is never compared with a count of teams
    expect(registerMatches(claim('users', 'people'), pool.register)).toEqual([]);
    expect(registerMatches(claim('customers', 'organisations'), pool.register)).toEqual([]);
    // customers vs companies match; so do users vs members
    expect(registerMatches(claim('customers', 'organisations'), [m('companies')]).map((e) => e.id)).toEqual(['ev-teams']);
    expect(registerMatches(claim('users', 'people'), [m('members')]).map((e) => e.id)).toEqual(['ev-teams']);
    expect(registerMatches(claim('teams', 'teams'), [m('users')])).toEqual([]);
    const rating = reg({ id: 'rt', kind: 'metric', claimType: 'social_proof', valueUnit: 'rating', valueNum: 4.6 });
    expect(registerMatches(mkClaim('social_proof', 'x', 'rating', { unitFamily: 'rating' }), pool.register)).toEqual([]);
    expect(registerMatches(mkClaim('social_proof', 'x', 'rating', { unitFamily: 'rating' }), [rating]).map((e) => e.id)).toEqual(['rt']);
  });
  it('performance by subject overlap >= 0.5', () => {
    expect(registerMatches(mkClaim('performance', 'x', 'Exports'), pool.register).map((e) => e.id)).toEqual(['ev-bench']);
    expect(registerMatches(mkClaim('performance', 'x', 'Billing'), pool.register)).toEqual([]);
    expect(registerMatches(mkClaim('performance', 'x', null), pool.register)).toEqual([]);
  });
  it('environmental by type', () => expect(registerMatches(mkClaim('environmental', 'x', null), pool.register).map((e) => e.id)).toEqual(['ev-renew']));
  it('performance also binds its Jira item (current-version rule) next to the benchmark', () => {
    const r = bindClaim(mkClaim('performance', 'Exports run 2× faster', 'Exports'), { jiraCandidates: pool.items.slice(0, 1), register: pool.register });
    expect(r.bindings.map((b) => b.refKind)).toEqual(['jira_issue', 'jira_version', 'evidence']);
  });
});

describe('bundleFromBindings', () => {
  it('resolves items, their fix versions, register rows and the library entry', () => {
    const lib: LibraryEntry = { id: 'L1', canonicalText: 't', claimType: 'availability', status: 'approved', bindings: [], approvedBy: 'u1', approvedAt: '2026-12-01' };
    const b = bundleFromBindings(
      [{ refKind: 'jira_issue', refId: '20001', source: 'auto' }, { refKind: 'evidence', refId: 'ev-soc2', source: 'auto' }, { refKind: 'library', refId: 'L1', source: 'library' }],
      { ...pool, library: [lib] },
    );
    expect(b.jiraItems.map((i) => i.key)).toEqual(['ACME-1']);
    expect(b.versions.map((v) => v.name)).toEqual(['Acme 4.2']);
    expect(b.register.map((e) => e.id)).toEqual(['ev-soc2']);
    expect(b.library).toEqual({ id: 'L1', approvedBy: 'u1', approvedAt: '2026-12-01' });
  });
});
