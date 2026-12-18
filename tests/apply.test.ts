import { describe, expect, it } from 'vitest';
import acmePage from './fixtures/acme-page.json';
import { applyRewrite, canApplyWording } from '../src/engine/apply';
import { computeAnchor, flattenAdf } from '../src/engine/adf';

const doc = (...paras: unknown[][]) => ({ type: 'doc', version: 1, content: paras.map((c) => ({ type: 'paragraph', content: c })) });
const t = (text: string, marks?: unknown[]) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const CLAIM = 'Smart Export is available now on all plans.';
const NEW = 'Smart Export is coming in February 2027.';

describe('applyRewrite (10.6)', () => {
  it('replaces the claim in the Acme page and the flattened text shows only that change', () => {
    const out = applyRewrite(acmePage, CLAIM, 0, NEW)!;
    expect(out).not.toBeNull();
    const before = flattenAdf(acmePage).text;
    expect(flattenAdf(out).text).toBe(before.replace(CLAIM, NEW));
  });

  it('does not modify its input', () => {
    const snap = JSON.stringify(acmePage);
    applyRewrite(acmePage, CLAIM, 0, NEW);
    expect(JSON.stringify(acmePage)).toBe(snap);
  });

  it('uses match_index to pick the occurrence', () => {
    const d = doc([t(CLAIM)], [t(CLAIM)]);
    const out = applyRewrite(d, CLAIM, 1, NEW)!;
    expect(flattenAdf(out).text).toBe(`${CLAIM}\n\n${NEW}`);
  });

  it('keeps the node marks and the text around the claim', () => {
    const marks = [{ type: 'strong' }];
    const d = doc([t(`Hello. ${CLAIM} Bye.`, marks)]);
    const out = applyRewrite(d, CLAIM, 0, NEW) as ReturnType<typeof doc>;
    const node = (out.content[0].content as Array<{ text: string; marks: unknown }>)[0];
    expect(node.text).toBe(`Hello. ${NEW} Bye.`);
    expect(node.marks).toEqual(marks);
  });

  it('returns null when the claim is split across text nodes (for example bold in the middle)', () => {
    const d = doc([t('Smart Export is '), t('available now', [{ type: 'strong' }]), t(' on all plans.')]);
    expect(applyRewrite(d, CLAIM, 0, NEW)).toBeNull();
  });

  it('returns null when the occurrence does not exist', () => {
    expect(applyRewrite(acmePage, CLAIM, 1, NEW)).toBeNull();
    expect(applyRewrite(acmePage, 'Not on the page at all.', 0, NEW)).toBeNull();
  });

  it('does not touch text inside expands (never anchorable) or placeholders', () => {
    const d = {
      type: 'doc', version: 1,
      content: [
        { type: 'expand', attrs: { title: 'x' }, content: [{ type: 'paragraph', content: [t(CLAIM)] }] },
        { type: 'paragraph', content: [{ type: 'mention', attrs: { id: '1', text: '@Ann' } }, t(' wrote this. '), t(CLAIM)] },
      ],
    };
    const out = applyRewrite(d, CLAIM, 0, NEW) as typeof d;
    const expand = out.content[0] as { content: Array<{ content: Array<{ text: string }> }> };
    expect(expand.content[0].content[0].text).toBe(CLAIM); // untouched
    const para = out.content[1] as { content: Array<{ type: string; text?: string }> };
    expect(para.content[0].type).toBe('mention');
    expect(para.content[2].text).toBe(NEW);
  });

  it('refuses empty input', () => {
    expect(applyRewrite(acmePage, '', 0, NEW)).toBeNull();
    expect(applyRewrite(acmePage, CLAIM, 0, '')).toBeNull();
  });
});

describe('canApplyWording', () => {
  it('is true only when the anchor is the whole claim text', () => {
    const flat = flattenAdf(acmePage);
    const start = flat.text.indexOf(CLAIM);
    expect(canApplyWording(computeAnchor(flat, start, start + CLAIM.length), CLAIM)).toBe(true);

    const split = flattenAdf(doc([t('Smart Export is '), t('available now', [{ type: 'strong' }]), t(' on all plans.')]));
    const a = computeAnchor(split, 0, CLAIM.length);
    expect(canApplyWording(a, CLAIM)).toBe(false);
    expect(canApplyWording(null, CLAIM)).toBe(false);
  });
});
