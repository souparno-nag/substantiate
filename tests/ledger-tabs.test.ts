import { describe, expect, it } from 'vitest';
import { fire, invoked, renderForge } from './helpers/render';

// A tab's content is our own React tree. If every panel is mounted when the ledger opens, each tab loads once
// and then shows stale data: later register entries and settings changes are missing from Activity.

describe('ledger tabs load when they are opened', () => {
  it('opening the ledger loads only the first tab (At risk)', async () => {
    await renderForge(async () => (await import('../src/frontend/components/ledger/LedgerApp')).LedgerApp, {
      ledgerAtRisk: { ok: true, now: '2026-12-20T10:00:00.000Z', rows: [] },
    });
    expect(invoked()).toEqual(['ledgerAtRisk']);
  });

  it('every visit to Activity loads it again', async () => {
    const now = '2026-12-20T10:00:00.000Z';
    await renderForge(async () => (await import('../src/frontend/components/ledger/LedgerApp')).LedgerApp, {
      ledgerAtRisk: { ok: true, now, rows: [] },
      ledgerActivity: { ok: true, now, rows: [] },
    });
    const activity = () => invoked().filter((n) => n === 'ledgerActivity').length;
    await fire('Tabs', 'onChange', 3);
    expect(activity()).toBe(1);
    await fire('Tabs', 'onChange', 0);
    await fire('Tabs', 'onChange', 3);
    expect(activity()).toBe(2);
  });
});
