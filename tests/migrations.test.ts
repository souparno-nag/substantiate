import { describe, it, expect } from 'vitest';
import { MIGRATIONS } from '../src/data/migrations';

describe('migrations', () => {
  it('has v001..v007 in order', () => {
    expect(MIGRATIONS.map((m) => m.name)).toEqual(['v001', 'v002', 'v003', 'v004', 'v005', 'v006', 'v007']);
  });
  it('is one idempotent statement each', () => {
    for (const m of MIGRATIONS) {
      expect(m.statement.trim().startsWith('CREATE TABLE IF NOT EXISTS')).toBe(true);
      expect(m.statement.includes(';')).toBe(false);
    }
  });
});
