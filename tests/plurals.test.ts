import { describe, expect, it } from 'vitest';
import * as copy from '../src/copy/strings';

describe('counts read as singular or plural, never "(s)"', () => {
  it('one and several', () => {
    expect(copy.ledgerCopy.savedAdded(1)).toBe('Entry added. 1 claim re-verified.');
    expect(copy.ledgerCopy.savedAdded(7)).toBe('Entry added. 7 claims re-verified.');
    expect(copy.ledgerCopy.savedUpdated(0)).toBe('Entry saved. 0 claims re-verified.');
    expect(copy.ledgerCopy.events.check_done(1, 'AI check')).toBe('Page checked: 1 claim, AI check');
    expect(copy.ledgerCopy.events.check_done(7, 'AI check')).toBe('Page checked: 7 claims, AI check');
    expect(copy.ledgerCopy.jiraRefs(1)).toBe('1 Jira item');
    expect(copy.ledgerCopy.jiraRefs(2)).toBe('2 Jira items');
    expect(copy.sampleCopy.doneSummary(1, 2)).toBe('1 item created, 2 already there.');
    expect(copy.sampleCopy.removedSummary(4, 0)).toBe('4 items deleted, 0 already gone.');
    expect(copy.panelCopy.capReached(1)).toContain('1 AI check was');
    expect(copy.timeCopy.daysAgo(1)).toBe('1 day ago');
    expect(copy.timeCopy.daysAgo(3)).toBe('3 days ago');
  });
  it('no "(s)" anywhere in the copy', () => {
    const src = JSON.stringify(Object.values(copy).map((group) => Object.values(group as object).map(String)));
    expect(src).not.toContain('(s)');
  });
});
