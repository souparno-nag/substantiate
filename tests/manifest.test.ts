import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('manifest', () => {
  const manifest = readFileSync('manifest.yml', 'utf8');

  it('subscribes the tripwire to issue updates and release events', () => {
    for (const event of ['avi:jira:updated:issue', 'avi:jira:released:version', 'avi:jira:unreleased:version', 'avi:jira:updated:version']) {
      expect(manifest).toContain(`- ${event}`);
    }
  });
});
