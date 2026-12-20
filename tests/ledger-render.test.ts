import { describe, expect, it } from 'vitest';
import { renderForge, texts, walk } from './helpers/render';
import type { ForgeNode } from './helpers/render';

// UI Kit's Text requires children. `<Text>{''}</Text>` is sent to Atlassian as a Text with none, which the
// Activity table did for every row that belongs to no page (register edits, settings changes).

const NOW = '2026-12-20T10:00:00.000Z';
const emptyTexts = (doc: ForgeNode): number => {
  let n = 0;
  walk(doc, (node) => {
    if (node.type === 'Text' && texts(node).join('') === '') n++;
  });
  return n;
};
const rowCount = (doc: ForgeNode): number => {
  let n = 0;
  walk(doc, (node) => {
    if (node.type === 'Row') n++;
  });
  return n;
};

describe('ledger tables send no empty text to UI Kit', () => {
  it('Activity: a row with no page', async () => {
    const doc = await renderForge(async () => (await import('../src/frontend/components/ledger/Activity')).Activity, {
      ledgerActivity: {
        ok: true,
        now: NOW,
        rows: [
          { id: 'a', at: NOW, text: 'Settings changed: AI checks per day: 200 → 50', page: null, actor: 'u1' },
          { id: 'b', at: NOW, text: 'Register entry added: ISO 27001 certificate', page: null, actor: null },
          { id: 'c', at: NOW, text: 'Page checked: 1 claim, AI check', page: { title: 'P', url: null }, actor: null },
        ],
      },
    });
    expect(rowCount(doc)).toBe(3);
    expect(emptyTexts(doc)).toBe(0);
    expect(texts(doc)).toEqual(expect.arrayContaining(['Settings changed: AI checks per day: 200 → 50', 'Register entry added: ISO 27001 certificate', 'Whole site']));
  });

  it('Evidence: an entry with no value, dates or link', async () => {
    const entry = { id: 'e', kind: 'note', claimType: 'environmental', title: 'Bare', subject: null, standard: null, valueNum: null, valueUnit: null, valueText: null, versionTested: null, asOf: null, validUntil: null, flags: [], sourceUrl: null, confluencePageId: null };
    const doc = await renderForge(async () => (await import('../src/frontend/components/ledger/Evidence')).Evidence, { ledgerEvidence: { ok: true, entries: [entry] } });
    expect(rowCount(doc)).toBe(1);
    expect(emptyTexts(doc)).toBe(0);
  });

  it('Library: an entry with no approval date', async () => {
    const row = { id: 'l', wording: 'W', typeLabel: 'Timing', evidence: 'Nothing on file', approvedBy: null, approvedAt: null, status: 'unused' };
    const doc = await renderForge(async () => (await import('../src/frontend/components/ledger/Library')).Library, { ledgerLibrary: { ok: true, rows: [row] } });
    expect(rowCount(doc)).toBe(1);
    expect(emptyTexts(doc)).toBe(0);
  });
});

describe('Waiting for legal', () => {
  const card = {
    id: 'c', claimText: 'Smart Export is coming in February.', typeLabel: 'Timing', verdict: 'supported', verdictLabel: 'Supported', lozenge: 'success', icon: 'check',
    reason: 'R', rewrite: null, checkedAt: NOW, lines: [{ source: 'jira', label: 'ACME-1', value: '', asOf: null, url: null, hidden: false }],
  };
  const load = async (rows: unknown[]) =>
    renderForge(async () => (await import('../src/frontend/components/ledger/Library')).Library, {
      ledgerLibrary: { ok: true, rows: [] },
      legalQueue: { ok: true, rows },
    });

  it('says when nothing is waiting', async () => {
    expect(texts(await load([]))).toContain('Nothing waiting for legal.');
  });

  it('shows the claim and its decisions, with suggested approval only when there is a suggestion', async () => {
    const row = { card, page: { title: 'P', url: null }, issueKey: 'LEG-1', issueUrl: null };
    const without = await load([row]);
    expect(emptyTexts(without)).toBe(0);
    expect(texts(without)).toEqual(expect.arrayContaining(['LEG-1', 'Approve as written', 'Reject']));
    expect(texts(without)).not.toContain('Approve suggested wording');
    expect(texts(await load([{ ...row, card: { ...card, rewrite: 'W' } }]))).toContain('Approve suggested wording');
  });
});
