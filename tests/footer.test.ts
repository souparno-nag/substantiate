import { describe, expect, it } from 'vitest';
import { panelCopy } from '../src/copy/strings';
import { footerDoc, ownersOf, pendingNotice, refreshedPinnedBody } from '../src/shared/footer';
import type { ClaimRecord } from '../src/shared/records';

const at = (h: number) => new Date(Date.parse('2026-12-20T00:00:00.000Z') + h * 3600_000).toISOString();
const claim = (id: string, verdict: ClaimRecord['verdict'], state: ClaimRecord['state'] = 'open') => ({ id, verdict, state, claimText: `Claim ${id}` }) as ClaimRecord;
const changed = (id: string, claimId: string, h: number, from: string, to: string, trigger = 'jira') => ({ id, at: at(h), kind: 'verdict_changed' as const, claimId, detail: { from, to, trigger } });
const footer = (h: number, covers: string[]) => ({ id: `f${h}`, at: at(h), kind: 'comment_posted' as const, claimId: null, detail: { footer: true, covers } });

describe('pending footer changes (brief 7.3 flow 2: one comment per page per six hours, the rest batched)', () => {
  it('announces a first change at once', () => {
    const n = pendingNotice([changed('e1', 'a', 1, 'supported', 'contradicted')], [claim('a', 'contradicted')], at(1));
    expect(n).toEqual({ changes: [{ claimId: 'a', claim: 'Claim a', from: 'supported', to: 'contradicted' }], trigger: 'jira', covers: ['e1'] });
  });

  it('holds changes for six hours after a comment, then posts them together', () => {
    const events = [
      changed('e1', 'a', 1, 'supported', 'contradicted'),
      footer(1, ['e1']),
      changed('e2', 'a', 2, 'contradicted', 'stale'),
      changed('e3', 'b', 3, 'contradicted', 'supported', 'scheduled'),
    ];
    const claims = [claim('a', 'stale'), claim('b', 'supported')];
    expect(pendingNotice(events, claims, at(6.9))).toBeNull();
    const n = pendingNotice(events, claims, at(7))!;
    expect(n.changes.map((c) => [c.claimId, c.from, c.to])).toEqual([['a', 'contradicted', 'stale'], ['b', 'contradicted', 'supported']]);
    expect(n.covers).toEqual(['e2', 'e3']);
    expect(n.trigger).toBe('scheduled');
  });

  it('says nothing when the changes cancel out, or when nothing is waiting', () => {
    const events = [changed('e1', 'a', 1, 'supported', 'contradicted'), changed('e2', 'a', 2, 'contradicted', 'supported')];
    expect(pendingNotice(events, [claim('a', 'supported')], at(3))).toBeNull();
    expect(pendingNotice([footer(1, [])], [], at(9))).toBeNull();
  });

  it('only tripwire changes count, not a check or a person’s edit', () => {
    const events = ['check', 'reverify', 'evidence'].map((t, i) => changed(`e${i}`, 'a', 1, 'supported', 'stale', t));
    expect(pendingNotice(events, [claim('a', 'stale')], at(2))).toBeNull();
  });

  it('leaves out resolved and deleted claims', () => {
    const events = [changed('e1', 'a', 1, 'supported', 'stale'), changed('e2', 'gone', 1, 'supported', 'stale'), changed('e3', 'b', 1, 'supported', 'stale')];
    const n = pendingNotice(events, [claim('a', 'stale', 'dismissed'), claim('b', 'stale', 'with_legal')], at(2))!;
    expect(n.changes.map((c) => c.claimId)).toEqual(['b']);
  });
});

describe('footer comment body (brief 10.5)', () => {
  const doc = footerDoc({ trigger: 'jira', changes: [{ claimId: 'a', claim: 'Smart Export is coming in February.', from: 'supported', to: 'contradicted' }] }, ['owner-1', 'owner-2']);
  const json = JSON.stringify(doc);

  it('mentions each owner and lists old → new', () => {
    expect(doc.content[0].content!.filter((n) => n.type === 'mention').map((n) => n.attrs!.id)).toEqual(['owner-1', 'owner-2']);
    expect(json).toContain("'Smart Export is coming in February.': Supported → Contradicted by evidence");
    expect(json).toContain('because a linked Jira work item or release changed. 1 claim changed:');
    expect(json).toContain('Automated check, not legal advice.');
  });

  it('carries no reason, evidence or Jira names', () => {
    expect(json).not.toMatch(/ACME-|Acme 4\./);
  });

  it('uses the stored owners, else the page owner', () => {
    expect(ownersOf('a,b,a', 'p')).toEqual(['a', 'b']);
    expect(ownersOf(null, 'p')).toEqual(['p']);
    expect(ownersOf('', null)).toEqual([]);
  });
});

describe('refreshing a pinned comment', () => {
  it('quotes the new verdict, reason and wording', () => {
    const body = refreshedPinnedBody('<p>Substantiate · Supported: old</p>', 'contradicted', 'Release Acme 4.3 is planned for 12 Mar 2027.', 'Smart Export is coming in March 2027.');
    expect(body).toContain('Contradicted by evidence: Release Acme 4.3');
    expect(body).toContain('coming in March 2027');
  });

  it('stays masked when the comment was masked', () => {
    const old = `<p>Substantiate · Supported: ${panelCopy.hiddenReason.replace("'", '&#39;')}</p>`;
    const body = refreshedPinnedBody(old, 'contradicted', 'Release Acme 4.3 is planned for 12 Mar 2027.', 'Smart Export is coming in March 2027.');
    expect(body).toContain('Based on evidence in a project');
    expect(body).not.toMatch(/Acme 4\.3|March 2027/);
  });
});
