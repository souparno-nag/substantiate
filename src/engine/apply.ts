import { anchorableText, flattenWithNodes } from './adf';
import type { Anchor } from './types';

// 10.6 Apply wording (pure part): replace the claim's text inside the one ADF text node that holds it.

/** Wording can be applied only when the whole claim lies inside one anchorable text node (10.1, 9.5). */
export function canApplyWording(anchor: Anchor | null | undefined, claimText: string): boolean {
  return !!anchor && anchor.anchorText === claimText;
}

/**
 * Returns a copy of the document with the `matchIndex`-th occurrence of `claimText` (counted in the
 * concatenated anchorable text, as computeAnchor does) replaced by `rewrite`, or null when that occurrence
 * does not exist or does not lie inside a single text node. The input is never modified; marks are kept.
 */
export function applyRewrite(adf: unknown, claimText: string, matchIndex: number, rewrite: string): unknown | null {
  if (!claimText || !rewrite) return null;
  const copy = JSON.parse(JSON.stringify(adf)) as unknown;
  const { flat, nodes } = flattenWithNodes(copy);
  const { text: concat, offsets } = anchorableText(flat);

  let at = concat.indexOf(claimText);
  for (let i = 0; i < matchIndex && at !== -1; i++) at = concat.indexOf(claimText, at + 1);
  if (at === -1) return null;

  for (const { span, at: spanAt } of offsets) {
    const len = span.end - span.start;
    if (at >= spanAt && at + claimText.length <= spanAt + len) {
      const node = nodes[flat.spans.indexOf(span)];
      if (!node || typeof node.text !== 'string') return null;
      const from = at - spanAt;
      node.text = node.text.slice(0, from) + rewrite + node.text.slice(from + claimText.length);
      return copy;
    }
  }
  return null;
}
