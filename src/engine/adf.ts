import { epochMsToISO, fmtDate } from './dates';
import type { Anchor, Block, FlatDoc, Span } from './types';

// 10.1 ADF flattening and anchors.

export interface AdfNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

const TEXT_BLOCKS = new Set(['paragraph', 'heading']);
const SKIP = new Set(['codeBlock', 'extension', 'bodiedExtension', 'inlineExtension', 'media', 'mediaSingle', 'mediaGroup']);
const EXPANDS = new Set(['expand', 'nestedExpand']);

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

/** Placeholder text for non-text inline nodes; null when the node isn't one. */
function placeholder(n: AdfNode): string | null {
  const a = n.attrs ?? {};
  switch (n.type) {
    case 'mention': {
      const t = str(a.text) || str(a.displayName) || 'user';
      return t.startsWith('@') ? t : `@${t}`;
    }
    case 'date': {
      const ts = Number(a.timestamp);
      return Number.isFinite(ts) ? fmtDate(epochMsToISO(ts)) : '';
    }
    case 'status':
      return str(a.text);
    case 'inlineCard': {
      const data = a.data as { name?: unknown } | undefined;
      return str(data?.name) || str(a.url);
    }
    case 'emoji':
      return str(a.text) || str(a.shortName);
    default:
      return null;
  }
}

export function flattenAdf(adf: unknown): FlatDoc {
  return flattenWithNodes(adf).flat;
}

/** As flattenAdf, plus the ADF text node behind each span (same index as flat.spans; null for breaks and placeholders). */
export function flattenWithNodes(adf: unknown): { flat: FlatDoc; nodes: Array<AdfNode | null> } {
  const blocks: Block[] = [];
  const spans: Span[] = [];
  const nodes: Array<AdfNode | null> = [];
  let text = '';

  type LocalSpan = { s: number; e: number; anchorable: boolean; node: AdfNode | null };
  const walkInline = (nodes: AdfNode[] | undefined, blockIdx: number, local: { buf: string }, localSpans: LocalSpan[], anchorOk: boolean): void => {
    for (const n of nodes ?? []) {
      if (n.type === 'text') {
        const t = n.text ?? '';
        if (t) {
          localSpans.push({ s: local.buf.length, e: local.buf.length + t.length, anchorable: anchorOk, node: n });
          local.buf += t;
        }
      } else if (n.type === 'hardBreak') {
        localSpans.push({ s: local.buf.length, e: local.buf.length + 1, anchorable: false, node: null });
        local.buf += '\n';
      } else {
        const p = placeholder(n);
        if (p !== null) {
          if (p) {
            localSpans.push({ s: local.buf.length, e: local.buf.length + p.length, anchorable: false, node: null });
            local.buf += p;
          }
        } else if (n.content) {
          walkInline(n.content, blockIdx, local, localSpans, anchorOk);
        }
      }
    }
  };

  const emitBlock = (n: AdfNode, inExpand: boolean): void => {
    const local = { buf: '' };
    const ls: LocalSpan[] = [];
    walkInline(n.content, blocks.length, local, ls, !inExpand);
    if (!local.buf.trim()) return;
    if (text) text += '\n\n';
    const start = text.length;
    text += local.buf;
    const idx = blocks.length;
    blocks.push({ start, end: text.length, kind: n.type ?? 'paragraph', inExpand });
    for (const s of ls) {
      spans.push({ start: start + s.s, end: start + s.e, anchorable: s.anchorable, block: idx });
      nodes.push(s.node);
    }
  };

  const walk = (n: AdfNode, inExpand: boolean): void => {
    if (!n || typeof n !== 'object') return;
    const t = n.type ?? '';
    if (SKIP.has(t)) return;
    if (TEXT_BLOCKS.has(t)) return emitBlock(n, inExpand);
    const exp = inExpand || EXPANDS.has(t);
    for (const c of n.content ?? []) {
      // A container may hold bare inline content (e.g. a taskItem); treat text-bearing leaves as blocks.
      if (c.type === 'text' || c.type === 'hardBreak' || placeholder(c) !== null) {
        emitBlock({ type: t, content: n.content }, exp);
        return;
      }
      walk(c, exp);
    }
  };

  walk(adf as AdfNode, false);
  return { flat: { text, blocks, spans }, nodes };
}

// ---------- anchors ----------

export const MIN_ANCHOR = 8;

function allIndexes(hay: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  let i = hay.indexOf(needle);
  while (i !== -1) {
    out.push(i);
    i = hay.indexOf(needle, i + 1);
  }
  return out;
}

/** Concatenated text of anchorable spans, and the offset of each span inside it. */
export function anchorableText(flat: FlatDoc): { text: string; offsets: Array<{ span: Span; at: number }> } {
  let text = '';
  const offsets: Array<{ span: Span; at: number }> = [];
  for (const s of flat.spans) {
    if (!s.anchorable) continue;
    offsets.push({ span: s, at: text.length });
    text += flat.text.slice(s.start, s.end);
  }
  return { text, offsets };
}

/**
 * anchor_text = the longest part of the claim inside one anchorable span (>= 8 chars, else null).
 * match_count = occurrences of anchor_text in the concatenated anchorable text;
 * match_index = the occurrence that overlaps the claim (0-based).
 */
export function computeAnchor(flat: FlatDoc, start: number, end: number): Anchor | null {
  const { text: concat, offsets } = anchorableText(flat);
  let best: { from: number; to: number; at: number } | null = null; // from/to in flat.text, at in concat
  for (const { span, at } of offsets) {
    const from = Math.max(start, span.start);
    const to = Math.min(end, span.end);
    if (to <= from) continue;
    if (!best || to - from > best.to - best.from) best = { from, to, at: at + (from - span.start) };
  }
  if (!best || best.to - best.from < MIN_ANCHOR) return null;
  const anchorText = flat.text.slice(best.from, best.to);
  const idxs = allIndexes(concat, anchorText);
  const matchIndex = idxs.indexOf(best.at);
  if (matchIndex === -1) return null;
  return { anchorText, matchIndex, matchCount: idxs.length };
}
