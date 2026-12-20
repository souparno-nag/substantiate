import { describe, expect, it } from 'vitest';
import { MAX_RESULT_BYTES, claimOut, summaryOf, toJson } from '../src/shared/actionResult';
import type { CardDTO } from '../src/shared/panel';

const NOTE = 'Automated check against evidence on file. Not legal advice.';
const card = (o: Partial<CardDTO> = {}): CardDTO => ({
  id: 'c1', claimText: 'Smart Export is available now.', type: 'availability', typeLabel: 'Availability', verdict: 'contradicted', verdictLabel: 'Contradicted by evidence',
  group: 'not_supported', lozenge: 'removed', icon: 'cross', reason: 'R', lines: [{ source: 'jira', label: 'SE-1 Smart Export', value: 'In Progress', asOf: '2026-12-20', url: 'https://x/browse/SE-1', hidden: false }],
  rewrite: 'Smart Export is coming in February 2027.', suggestion: null, state: 'open', legalIssueKey: null, approval: null, position: 0, canApply: true, canPin: true, pinned: false,
  pinFailed: false, hasHidden: false, checkedAt: '2026-12-20T09:00:00.000Z', ...o,
});

describe('action result (brief 12.2)', () => {
  it('has the documented shape', () => {
    expect(JSON.parse(toJson({ summary: 'S', claims: [claimOut(card())], mode: 'ai' }))).toEqual({
      summary: 'S',
      claims: [
        {
          id: 'c1', claim: 'Smart Export is available now.', type: 'availability', verdict: 'Contradicted by evidence', reason: 'R',
          evidence: [{ source: 'jira', label: 'SE-1 Smart Export', value: 'In Progress', asOf: '2026-12-20', url: 'https://x/browse/SE-1' }],
          suggested: 'Smart Export is coming in February 2027.',
        },
      ],
      mode: 'ai',
      note: NOTE,
    });
  });

  it('counts the groups, leaving out empty ones', () => {
    expect(summaryOf([card(), card(), card(), card({ verdict: 'stale' }), card({ verdict: 'needs_qualifier' }), card({ verdict: 'supported' }), card({ verdict: 'supported' })])).toBe('3 not supported, 2 need attention, 2 supported');
    expect(summaryOf([card({ verdict: 'supported' })])).toBe('1 supported');
    expect(summaryOf([])).toContain('No checkable claims found.');
  });

  it('puts notices before the not-legal-advice line', () => {
    expect(JSON.parse(toJson({ summary: 'S', notices: ['One.', 'Two.'] })).note).toBe(`One. Two. ${NOTE}`);
  });

  it('stays under the size limit in bytes, says how much is shown, and is still JSON', () => {
    const long = Array.from({ length: 40 }, (_, i) => claimOut(card({ id: `c${i}`, claimText: `2× “${'é'.repeat(180)}”`, reason: 'r'.repeat(140) })));
    const out = toJson({ summary: 'S', claims: long });
    expect(Buffer.byteLength(out)).toBeLessThanOrEqual(MAX_RESULT_BYTES);
    const r = JSON.parse(out);
    expect(r.claims.length).toBeGreaterThan(5);
    expect(r.claims[0].id).toBe('c0');
    expect(r.note).toBe(`Showing the first ${r.claims.length} of 40; the rest didn't fit. ${NOTE}`);
  });

  it('says where a claim stands with legal, without account ids', () => {
    const approval = { by: 'acc-1', at: '2026-12-19T22:00:00.000Z' };
    expect(claimOut(card({ state: 'with_legal', legalIssueKey: 'LEG-1' })).status).toBe('With legal: LEG-1');
    expect(claimOut(card({ state: 'rejected', legalIssueKey: 'LEG-1' })).status).toBe('Legal rejected this wording');
    expect(claimOut(card({ state: 'approved', approval })).status).toBe('Legal approved this wording on 19 Dec 2026');
    expect(claimOut(card({ state: 'approved_rewrite', approval })).status).toBe('Legal approved the suggested wording on 19 Dec 2026.');
    expect(JSON.stringify(claimOut(card({ state: 'approved', approval })))).not.toContain('acc-1');
    expect(claimOut(card())).not.toHaveProperty('status');
  });
});
