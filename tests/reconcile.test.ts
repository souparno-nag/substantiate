import { describe, expect, it } from 'vitest';
import { reconcileClaims } from '../src/engine/reconcile';

const row = (id: string, claimHash: string, matchIndex: number | null = 0) => ({ id, claimHash, matchIndex });

describe('reconcileClaims', () => {
  it('continues a stored claim with the same hash, in any order', () => {
    const r = reconcileClaims([row('a', 'h1'), row('b', 'h2')], ['h2', 'h1']);
    expect(r.existingIdFor).toEqual(['b', 'a']);
    expect(r.deleteIds).toEqual([]);
  });
  it('marks new claims and deletes rows that left the page', () => {
    const r = reconcileClaims([row('a', 'h1'), row('b', 'h2')], ['h1', 'h3']);
    expect(r.existingIdFor).toEqual(['a', null]);
    expect(r.deleteIds).toEqual(['b']);
  });
  it('pairs repeated claims in match_index order', () => {
    const r = reconcileClaims([row('z', 'h', 1), row('y', 'h', 0)], ['h', 'h']);
    expect(r.existingIdFor).toEqual(['y', 'z']);
  });
  it('a claim repeated more often than before gets a new row for the extra one', () => {
    const r = reconcileClaims([row('a', 'h')], ['h', 'h']);
    expect(r.existingIdFor).toEqual(['a', null]);
  });
  it('a claim repeated less often deletes the extra row', () => {
    const r = reconcileClaims([row('a', 'h', 0), row('b', 'h', 1)], ['h']);
    expect(r.existingIdFor).toEqual(['a']);
    expect(r.deleteIds).toEqual(['b']);
  });
  it('empty stored rows: everything is new; empty incoming: everything is deleted', () => {
    expect(reconcileClaims([], ['h']).existingIdFor).toEqual([null]);
    expect(reconcileClaims([row('a', 'h')], []).deleteIds).toEqual(['a']);
  });
});
