import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verdictLabels } from '../src/copy/strings';

const read = (p: string) => readFileSync(p, 'utf8');
const manifest = read('manifest.yml');
const SKILL = 'skills/substantiation-rules';
const skill = read(`${SKILL}/SKILL.md`);
const GET_TOOLS = ['check-text-claims', 'get-page-claims', 'find-evidence', 'list-approved-claims', 'claims-at-risk'];
const field = (doc: string, name: string) => doc.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1] ?? '';
/** The lines of a manifest block: from a key to the next line indented no deeper. */
const block = (start: string) => {
  const lines = manifest.split('\n');
  const i = lines.indexOf(start);
  const depth = start.search(/\S/);
  const end = lines.findIndex((l, n) => n > i && l.trim() !== '' && l.search(/\S/) <= depth);
  return lines.slice(i, end).join('\n');
};

describe('substantiation-rules skill (brief 12.3)', () => {
  it('has valid frontmatter', () => {
    expect(field(skill, 'name')).toBe('substantiation-rules');
    expect(field(skill, 'description').length).toBeGreaterThanOrEqual(50);
    expect(field(skill, 'allowed-tools').split(' ')).toEqual(GET_TOOLS);
    expect(field(skill, 'license')).toBe('MIT');
  });
  it('stays under 200 lines and explains every tool and every verdict by its exact name', () => {
    expect(skill.split('\n').length).toBeLessThan(200);
    for (const t of GET_TOOLS) expect(skill).toContain(`### \`${t}\``);
    for (const v of Object.values(verdictLabels)) expect(skill).toContain(`| ${v} |`);
  });
  it('links only to references that exist, and to all of them', () => {
    const linked = new Set(Array.from(skill.matchAll(/`(references\/[a-z-]+\.md)`/g), (m) => m[1]));
    for (const l of linked) expect(existsSync(`${SKILL}/${l}`), l).toBe(true);
    expect([...linked].sort()).toEqual(readdirSync(`${SKILL}/references`).map((f) => `references/${f}`).sort());
  });
  it('gives each outside reference a date and a link, and says it is not legal advice', () => {
    for (const f of ['us-ftc-nad.md', 'eu-empco.md', 'security-wording.md']) {
      const doc = read(`${SKILL}/references/${f}`);
      expect(doc, f).toMatch(/https:\/\//);
      expect(doc, f).toMatch(/\d{1,2} [A-Z][a-z]+ 20\d\d/);
      expect(doc, f).toMatch(/Not legal\s+advice/);
    }
  });
});

describe('agent and MCP', () => {
  it('the agent prompt is the one in the brief', () => {
    const brief = read('docs/PROJECT_BRIEF.md');
    const at = brief.indexOf('```\n', brief.indexOf('### 12.1 Agent prompt')) + 4;
    expect(read('agent/prompt.txt')).toBe(brief.slice(at, brief.indexOf('```', at)));
    expect(manifest).not.toContain('followUpPrompt'); // makes forge lint fail
  });
  it('MCP exposes each read-only action once, and never the one that writes', () => {
    const tools = Array.from(block('  rovo:mcp:').matchAll(/^ {8}- ([a-z-]+)$/gm), (m) => m[1]);
    expect(tools).toEqual(GET_TOOLS);
    for (const t of tools) expect(manifest.match(new RegExp(`^ {4}- key: ${t}$`, 'gm')), t).toHaveLength(1);
    expect(manifest.match(/name: Check claims in text/g)).toHaveLength(1);
  });
  it('the open-source skill for outside agents names the tool, the server and the limits', () => {
    const doc = read('integrations/mcp-skill/SKILL.md');
    expect(doc).toContain(`https://mcp.atlassian.com/forge/${manifest.match(/ecosystem::app\/([0-9a-f-]+)/)![1]}`);
    for (const t of GET_TOOLS) expect(doc).toContain(`\`${t}\``);
    expect(doc).toContain('not legal advice');
    expect(doc).toMatch(/Never present\s+copy as approved/);
  });
});
