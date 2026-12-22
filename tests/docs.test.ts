import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { footerCopy, panelCopy, reviewCopy, sampleCopy, verdictLabels } from '../src/copy/strings';
import { SETTING_DEFAULTS } from '../src/shared/settings';

// People follow these documents word for word, so what they quote has to match the app.
const read = (p: string) => readFileSync(p, 'utf8');
const flat = (p: string) => read(p).replace(/\s+/g, ' ');
const manifest = read('manifest.yml');
const judges = flat('docs/JUDGES.md');

describe('docs match the app', () => {
  it('JUDGES explains every permission, and no others', () => {
    const scopes = Array.from(manifest.slice(manifest.indexOf('  scopes:')).matchAll(/^ {4}- ([a-z:.-]+)/gm), (m) => m[1]);
    expect(scopes.length).toBeGreaterThan(10);
    const table = read('docs/JUDGES.md').split('## Permissions')[1].split('\n## ')[0];
    expect(Array.from(table.matchAll(/`([a-z]+:[a-z:.-]+)`/g), (m) => m[1]).sort()).toEqual([...scopes].sort());
  });
  it('the MCP address uses the app id', () => {
    const id = manifest.match(/ecosystem::app\/([0-9a-f-]+)/)![1];
    expect(judges).toContain(`https://mcp.atlassian.com/forge/${id}`);
  });
  it('JUDGES uses the names on the buttons and pages', () => {
    for (const s of [sampleCopy.load, sampleCopy.removeSample, sampleCopy.launchTitle, reviewCopy.heading, reviewCopy.approveSuggested, panelCopy.sendToLegal, panelCopy.applyWording, panelCopy.pinComment]) expect(judges).toContain(s);
    for (const s of Object.values(sampleCopy.claims)) if (typeof s === 'string') expect(judges).toContain(s);
    expect(judges).toContain(`${SETTING_DEFAULTS.daily_check_cap} AI checks per site per day`);
  });
  it('the click-through quotes the footer comment exactly', () => {
    const t = flat('docs/FINAL_TEST.md');
    for (const why of Object.values(footerCopy.because)) expect(t).toContain(`"${why}"`);
    expect(footerCopy.closing).toContain('Automated check, not legal advice.');
    expect(t).toContain('Automated check, not legal advice.');
  });
  it('RULES names every result and the default limits', () => {
    const rules = flat('docs/RULES.md');
    for (const v of Object.values(verdictLabels)) expect(rules).toContain(`| ${v} |`);
    expect(rules).toContain(`${SETTING_DEFAULTS.benchmark_max_age_months} months`);
    expect(rules).toContain(`${SETTING_DEFAULTS.metric_max_age_days} days`);
  });
  it('say that this is not legal advice', () => {
    for (const p of ['README.md', 'docs/JUDGES.md', 'docs/RULES.md']) expect(flat(p), p).toMatch(/not legal advice/i);
  });
  it('have no broken links between files', () => {
    for (const p of ['README.md', 'docs/JUDGES.md', 'docs/RULES.md', 'docs/PRIVACY.md']) {
      const text = read(p).replace(/<!--[\s\S]*?-->/g, '');
      for (const [, href] of text.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) expect(existsSync(join(dirname(p), href)), `${p} → ${href}`).toBe(true);
    }
  });
});
