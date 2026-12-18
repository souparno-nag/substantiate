import { describe, expect, it } from 'vitest';
import { legalDescription, legalSummary } from '../src/shared/legal';

const card = {
  claimText: 'Smart Export is available now on all plans.',
  verdictLabel: 'Contradicted by evidence',
  typeLabel: 'Availability',
  reason: "Release Acme 4.2 isn't released yet; it's planned for 12 Feb 2027.",
  rewrite: 'Smart Export is coming in February 2027.',
  lines: [
    { source: 'jira' as const, label: 'ACME-1 Smart Export', value: 'Status: In Progress', asOf: '2026-12-20', url: 'https://x.atlassian.net/browse/ACME-1', hidden: false },
    { source: 'register' as const, label: 'Note', value: 'On file', asOf: null, url: null, hidden: false },
  ],
};
const BANNED = /\b(illegal|unlawful|false|lie|lying|guarantee[sd]?|compliant|safe to publish)\b|\bviolat/i;
const flat = (n: unknown): string => JSON.stringify(n);

describe('legal work item (brief 12.2)', () => {
  it('summary quotes the claim and is capped for Jira', () => {
    expect(legalSummary(card.claimText)).toBe('Legal review: Smart Export is available now on all plans.');
    expect(legalSummary('x'.repeat(500)).length).toBeLessThanOrEqual(240);
  });
  const doc = legalDescription({ card, pageTitle: 'Acme Notes launch copy (sample)', pageUrl: 'https://x.atlassian.net/wiki/spaces/MD/pages/1', note: 'Please review before Monday.' });
  it('has the claim, result, reason, evidence with its link, wording, page link and note', () => {
    const s = flat(doc);
    for (const want of [card.claimText, 'Contradicted by evidence (Availability)', card.reason, 'ACME-1 Smart Export: Status: In Progress (as of 20 Dec 2026)', 'https://x.atlassian.net/browse/ACME-1', card.rewrite, 'Acme Notes launch copy (sample)', 'https://x.atlassian.net/wiki/spaces/MD/pages/1', 'Please review before Monday.', 'not legal advice'])
      expect(s, want).toContain(want);
  });
  it('is a valid ADF doc and has no banned words', () => {
    expect(doc).toMatchObject({ type: 'doc', version: 1 });
    expect(flat(doc)).not.toMatch(BANNED);
  });
  it('says so when there is no evidence, and omits the optional parts', () => {
    const d = legalDescription({ card: { ...card, lines: [], rewrite: null }, pageTitle: 'T', pageUrl: null, note: null });
    const s = flat(d);
    expect(s).toContain('No evidence was found.');
    expect(s).not.toContain('Suggested wording');
    expect(s).not.toContain('Note from the requester');
  });
});
