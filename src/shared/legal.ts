import { legalCopy } from '../copy/strings';
import type { CardDTO } from './panel';
import { fmtDate } from '../engine/dates';

// Send to legal: the Jira work item (brief 7.3 flow 5, 12.2). Built from the card the user saw, so hidden evidence stays hidden.

type AdfNode = { type: string; attrs?: Record<string, unknown>; content?: AdfNode[]; text?: string; marks?: Array<{ type: string; attrs?: Record<string, unknown> }> };

const text = (t: string, marks?: AdfNode['marks']): AdfNode => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const para = (...c: AdfNode[]): AdfNode => ({ type: 'paragraph', content: c });
const heading = (t: string): AdfNode => ({ type: 'heading', attrs: { level: 3 }, content: [text(t)] });
const link = (label: string, href: string): AdfNode => text(label, [{ type: 'link', attrs: { href } }]);

export function legalSummary(claimText: string): string {
  const s = legalCopy.summary(claimText.replace(/\s+/g, ' ').trim());
  return s.length > 240 ? `${s.slice(0, 239).trimEnd()}…` : s;
}

export interface LegalInput {
  card: Pick<CardDTO, 'claimText' | 'verdictLabel' | 'typeLabel' | 'reason' | 'lines' | 'rewrite'>;
  pageTitle: string;
  pageUrl: string | null;
  note: string | null;
}

export function legalDescription(i: LegalInput): { type: 'doc'; version: 1; content: AdfNode[] } {
  const c = i.card;
  const content: AdfNode[] = [
    para(text(legalCopy.intro)),
    heading(legalCopy.claimHeading),
    para(text(c.claimText)),
    heading(legalCopy.verdictHeading),
    para(text(legalCopy.verdictLine(c.verdictLabel, c.typeLabel))),
    heading(legalCopy.reasonHeading),
    para(text(c.reason)),
    heading(legalCopy.evidenceHeading),
  ];
  if (c.lines.length === 0) content.push(para(text(legalCopy.noEvidence)));
  else {
    content.push({
      type: 'bulletList',
      content: c.lines.map((l): AdfNode => {
        const label = legalCopy.evidenceItem(l.label, l.value, l.asOf ? fmtDate(l.asOf) : '');
        return { type: 'listItem', content: [para(l.url ? link(label, l.url) : text(label))] };
      }),
    });
  }
  if (c.rewrite) content.push(heading(legalCopy.suggestedHeading), para(text(c.rewrite)));
  content.push(heading(legalCopy.pageHeading), para(i.pageUrl ? link(i.pageTitle, i.pageUrl) : text(i.pageTitle)));
  if (i.note) content.push(heading(legalCopy.noteHeading), para(text(i.note)));
  return { type: 'doc', version: 1, content };
}
