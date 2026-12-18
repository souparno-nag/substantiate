import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('src/engine is pure (brief 15)', () => {
  const list = files('src/engine');
  it('has engine files', () => expect(list.length).toBeGreaterThan(10));
  const banned: Array<[string, RegExp]> = [
    ['Forge import', /from\s+['"]@forge/],
    ['network', /\bfetch\s*\(|requestJira|requestConfluence|XMLHttpRequest/],
    ['clock', /new Date\s*\(|Date\.now|performance\.now/],
    ['environment', /process\.env/],
    ['Math.random', /Math\.random/],
    ['other layers', /from\s+['"]\.\.?\/(\.\.\/)*(data|atlassian|resolvers|jobs|actions|sample|frontend)\b/],
  ];
  for (const [name, re] of banned) {
    it(`no ${name}`, () => {
      for (const f of list) expect(readFileSync(f, 'utf8'), f).not.toMatch(re);
    });
  }
  it('engine only imports user-facing copy from src/copy', () => {
    for (const f of list) {
      const imports = readFileSync(f, 'utf8').match(/from\s+'(\.\.?\/[^']*)'/g) ?? [];
      for (const i of imports) expect(i).not.toMatch(/atlassian|data\//);
    }
  });
});
