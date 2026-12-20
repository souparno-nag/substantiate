import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Forge SQL is one database per installation, so Confluence and Jira have to share one (brief 13.18).
describe('manifest', () => {
  const manifest = readFileSync('manifest.yml', 'utf8');

  it('declares Confluence and Jira as one installation', () => {
    expect(manifest).toMatch(/^  compatibility:\n    confluence:\n      required: true\n    jira:\n      required: false$/m);
  });

  it('sweeps every five minutes, so tripwires do not depend on Jira events', () => {
    expect(manifest).toMatch(/- key: tripwire-sweep\n      function: fn-tripwire-sweep\n      interval: fiveMinute/);
  });

  it('subscribes the tripwire to issue updates and release events', () => {
    for (const event of ['avi:jira:updated:issue', 'avi:jira:released:version', 'avi:jira:unreleased:version', 'avi:jira:updated:version']) {
      expect(manifest).toContain(`- ${event}`);
    }
  });
});
