import { inlineCommentCopy } from '../copy/strings';

// 11.4 Inline comment (pinned, asApp): "Substantiate · {Verdict}: {reason} Suggested: '{rewrite}'. Open Check claims for evidence. Not legal advice."

export function inlineCommentText(verdictLabel: string, reason: string, rewrite: string | null): string {
  return inlineCommentCopy.body(verdictLabel, reason) + (rewrite ? inlineCommentCopy.suggested(rewrite) : '') + inlineCommentCopy.tail;
}
export const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Confluence storage format for the comment body. */
export function inlineCommentStorage(verdictLabel: string, reason: string, rewrite: string | null): string {
  return `<p>${escapeXml(inlineCommentText(verdictLabel, reason, rewrite))}</p>`;
}
