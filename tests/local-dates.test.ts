import { describe, expect, it } from 'vitest';
import React from 'react';
import { evidenceAsOf, localDate } from '../src/shared/time';
import { renderForge, texts } from './helpers/render';

const LATE = '2026-12-19T19:00:00.000Z'; // already 20 Dec in India, still 19 Dec in UTC

describe('localDate', () => {
  it("shows an instant in the viewer's zone, on either side of UTC", () => {
    expect(localDate(LATE, 'Asia/Kolkata')).toBe('20 Dec 2026');
    expect(localDate(LATE, 'UTC')).toBe('19 Dec 2026');
    expect(localDate('2026-12-20T03:00:00.000Z', 'America/Los_Angeles')).toBe('19 Dec 2026');
  });
  it('never shifts a calendar date', () => {
    for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', null]) expect(localDate('2027-07-08', zone)).toBe('8 Jul 2027');
  });
  it('falls back to UTC and says so when the zone is missing or unknown', () => {
    expect(localDate(LATE, null)).toBe('19 Dec 2026 UTC');
    expect(localDate(LATE, undefined)).toBe('19 Dec 2026 UTC');
    expect(localDate(LATE, 'Mars/Olympus')).toBe('19 Dec 2026 UTC');
  });
});

describe('evidence as-of dates', () => {
  it('a Jira line stamped with the check day follows the check time', () => {
    expect(evidenceAsOf({ source: 'jira', asOf: '2026-12-19' }, LATE, 'Asia/Kolkata')).toBe('20 Dec 2026');
    expect(evidenceAsOf({ source: 'jira', asOf: '2026-12-19' }, LATE, null)).toBe('19 Dec 2026 UTC');
  });
  it('register dates are calendar dates; a library approval time is an instant', () => {
    expect(evidenceAsOf({ source: 'register', asOf: '2026-12-19' }, LATE, 'Asia/Kolkata')).toBe('19 Dec 2026');
    expect(evidenceAsOf({ source: 'library', asOf: LATE }, LATE, 'Asia/Kolkata')).toBe('20 Dec 2026');
    expect(evidenceAsOf({ source: 'register', asOf: null }, LATE, 'Asia/Kolkata')).toBeNull();
  });
});

describe('on screen', () => {
  const activity = { ledgerActivity: { ok: true, now: '2026-12-19T19:17:00.000Z', rows: [{ id: 'a', at: LATE, text: 'x', page: null, actor: null }] } };
  const load = async () => (await import('../src/frontend/components/ledger/Activity')).Activity;

  it("Activity uses the time zone from the product context", async () => {
    expect(texts(await renderForge(load, activity, { timezone: 'Asia/Kolkata' }))).toContain('20 Dec 2026 · 17 min ago');
  });
  it('Activity labels UTC when the context has no time zone', async () => {
    expect(texts(await renderForge(load, activity))).toContain('19 Dec 2026 UTC · 17 min ago');
  });
  it('the claim card shows a Jira as-of date in the local zone', async () => {
    const card = {
      id: 'c', claimText: 'x', type: 'timing', typeLabel: 'Timing', verdict: 'supported', verdictLabel: 'Supported', group: 'ok', lozenge: 'success', icon: 'check', reason: 'r',
      lines: [{ source: 'jira', label: 'ACME-1', value: 'v', asOf: '2026-12-19', url: null, hidden: false }], rewrite: null, suggestion: null, state: 'open', legalIssueKey: null,
      approval: null, position: 0, canApply: false, canPin: false, pinned: false, pinFailed: false, hasHidden: false, checkedAt: LATE,
    };
    const actions = { apply() {}, pin() {}, change() {}, legal() {}, dismiss() {}, restore() {}, ask() {} };
    const doc = await renderForge(
      async () => {
        const { ClaimCard } = await import('../src/frontend/components/ClaimCard');
        return () => React.createElement(ClaimCard, { card: card as never, actions, busy: false, canAsk: false, canLegal: false });
      },
      {},
      { timezone: 'Asia/Kolkata' },
    );
    expect(texts(doc)).toContain('as of 20 Dec 2026');
  });
});
