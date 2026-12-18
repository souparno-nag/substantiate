import { describe, expect, it } from 'vitest';
import edge from './fixtures/adf-edge.json';
import acme from './fixtures/acme-page.json';
import { anchorableText, computeAnchor, flattenAdf } from '../src/engine/adf';

const flat = flattenAdf(edge);

describe('flattenAdf', () => {
  it('joins blocks with a blank line and keeps blocks in order', () => {
    const f = flattenAdf(acme);
    expect(f.text.split('\n\n')[1]).toBe('Smart Export is available now on all plans.');
    expect(f.blocks).toHaveLength(8);
    for (const b of f.blocks) expect(f.text.slice(b.start, b.end).length).toBeGreaterThan(0);
  });
  it('renders mention, date and status as non-anchorable placeholders', () => {
    expect(flat.text).toContain('Hello @Priya Shah said 13 Feb 2027 and status In Progress.');
    const at = flat.text.indexOf('@Priya Shah');
    const span = flat.spans.find((s) => s.start === at)!;
    expect(span.anchorable).toBe(false);
    const dateAt = flat.text.indexOf('13 Feb 2027');
    expect(flat.spans.find((s) => s.start === dateAt)!.anchorable).toBe(false);
    const statusAt = flat.text.indexOf('In Progress');
    expect(flat.spans.find((s) => s.start === statusAt)!.anchorable).toBe(false);
  });
  it('renders inlineCard url and emoji text as placeholders', () => {
    expect(flat.text).toContain('See https://example.invalid/page and 🎉 now.');
  });
  it('turns hardBreak into a newline inside one block', () => {
    expect(flat.text).toContain('First line\nSecond line is longer than eight characters.');
  });
  it('skips codeBlock and extensions', () => {
    expect(flat.text).not.toContain('in code');
    expect(flat.text).not.toContain('Hidden macro');
  });
  it('reads expand content but never anchors inside it', () => {
    const at = flat.text.indexOf('Smart Export is available now in the expand.');
    expect(at).toBeGreaterThan(-1);
    expect(flat.spans.filter((s) => s.start >= at && s.end <= at + 44).every((s) => !s.anchorable)).toBe(true);
    expect(computeAnchor(flat, at, at + 44)).toBeNull();
  });
  it('reads list items, table cells and panels as blocks', () => {
    for (const t of ['Item one is here', 'Item two is here', 'Cell text number one', 'Cell text number two', 'Panel text is anchorable.']) {
      expect(flat.text).toContain(t);
    }
  });
});

describe('anchors', () => {
  it('a claim split across bold text anchors on its longest single text node', () => {
    const s = flat.text.indexOf('Trusted by');
    const e = s + 'Trusted by 500+ teams worldwide.'.length;
    expect(flat.text.slice(s, e)).toBe('Trusted by 500+ teams worldwide.');
    const a = computeAnchor(flat, s, e)!;
    expect(a.anchorText).toBe(' teams worldwide.');
    expect(a).toMatchObject({ matchIndex: 0, matchCount: 1 });
  });
  it('no anchor when the longest piece is under 8 characters', () => {
    const s = flat.text.indexOf('500+');
    expect(computeAnchor(flat, s, s + 4)).toBeNull();
  });
  it('counts repeated text and picks the occurrence that overlaps the claim', () => {
    const first = flat.text.indexOf('Repeat claim text here.');
    const second = flat.text.indexOf('Repeat claim text here.', first + 1);
    expect(computeAnchor(flat, first, first + 23)).toMatchObject({ matchIndex: 0, matchCount: 2 });
    expect(computeAnchor(flat, second, second + 23)).toMatchObject({ matchIndex: 1, matchCount: 2 });
  });
  it('anchorableText excludes placeholders', () => {
    expect(anchorableText(flat).text).not.toContain('Priya');
  });
});
