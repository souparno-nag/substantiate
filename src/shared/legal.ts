import { legalCopy, reviewCopy } from '../copy/strings';
import type { CardDTO } from './panel';
import { flattenAdf } from '../engine/adf';
import { fmtDate } from '../engine/dates';
import { extractClaims } from '../engine/extract';
import type { Binding, ClaimType, LibraryEntry } from '../engine/types';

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

// ---------- the decision (brief 11.6) ----------
export type Decision = 'written' | 'suggested' | 'reject';

/**
 * What an approval keeps: the work item, the register entries and versions a person picked. Versions that were only
 * read from a work item's fix versions are left out, so the approved wording follows the item when they move.
 */
export function libraryBindings(bindings: Binding[]): LibraryEntry['bindings'] {
  const kept = bindings.filter((b) =>
    b.refKind === 'jira_issue' || (b.refKind === 'jira_version' && b.source === 'user') || (b.refKind === 'evidence' && b.refId !== 'none'),
  );
  return Array.from(new Map(kept.map((b) => [`${b.refKind}:${b.refId}`, { refKind: b.refKind, refId: b.refId }])).values());
}

/** The claim type the detectors give a suggested wording ("available now" rewritten to "coming in" becomes timing). */
export function wordingType(wording: string, today: string, fallback: ClaimType): ClaimType {
  const flat = flattenAdf({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: wording }] }] });
  return extractClaims(flat, { mode: 'basic', today })[0]?.type ?? fallback;
}

/** The Jira comment that records a decision. */
export function decisionComment(decision: Decision, claim: string, wording: string | null, note: string | null): { type: 'doc'; version: 1; content: AdfNode[] } {
  const first =
    decision === 'written' ? reviewCopy.commentApproved(claim) : decision === 'suggested' ? reviewCopy.commentSuggested(claim, wording ?? '') : reviewCopy.commentRejected(claim);
  return commentDoc(first, note ? reviewCopy.commentNote(note) : null);
}
export const commentDoc = (...lines: Array<string | null>): { type: 'doc'; version: 1; content: AdfNode[] } => ({
  type: 'doc',
  version: 1,
  content: lines.filter((l): l is string => !!l).map((l) => para(text(l))),
});
