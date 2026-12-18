import api, { route } from '@forge/api';

export interface InlineCommentResult {
  status: number;
  id?: string;
  error?: string;
}

/**
 * Spike 1. Creates an inline comment anchored to `anchorText` on a page.
 * App-authored comments go through asApp (brief section 7.4).
 * matchCount/matchIndex default to 1/0; the real engine computes them (section 10.1).
 */
export async function createInlineComment(
  pageId: string,
  anchorText: string,
  commentText: string,
  matchIndex = 0,
  matchCount = 1,
): Promise<InlineCommentResult> {
  const escaped = commentText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/inline-comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      pageId,
      body: { representation: 'storage', value: `<p>${escaped}</p>` },
      inlineCommentProperties: {
        textSelection: anchorText,
        textSelectionMatchCount: matchCount,
        textSelectionMatchIndex: matchIndex,
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) return { status: res.status, error: text.slice(0, 500) };
  try {
    return { status: res.status, id: String((JSON.parse(text) as { id: string }).id) };
  } catch {
    return { status: res.status, error: 'Unparseable response' };
  }
}
