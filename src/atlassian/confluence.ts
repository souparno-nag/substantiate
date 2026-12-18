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

// ---- Sample loader (asUser: pages are created as the person who clicked Load) ----
export interface SpaceSummary {
  id: string;
  key: string;
  name: string;
}
export async function listSpaces(): Promise<SpaceSummary[]> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=100&status=current`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Confluence ${res.status}`);
  const body = (await res.json()) as { results: Array<{ id: string; key: string; name: string; type?: string }> };
  return body.results.filter((s) => s.type !== 'personal' && s.type !== 'collaboration').map((s) => ({ id: s.id, key: s.key, name: s.name }));
}

export interface PageRef {
  id: string;
  url: string | null;
  reused: boolean;
}
function pageUrl(body: { _links?: { base?: string; webui?: string } }): string | null {
  const l = body._links;
  return l?.base && l.webui ? `${l.base}${l.webui}` : null;
}
export async function findPageByTitle(spaceId: string, title: string): Promise<PageRef | null> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}/pages?title=${title}&limit=1`, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const body = (await res.json()) as { results: Array<{ id: string; _links?: { webui?: string } }>; _links?: { base?: string } };
  const p = body.results[0];
  return p ? { id: p.id, url: body._links?.base && p._links?.webui ? `${body._links.base}${p._links.webui}` : null, reused: true } : null;
}
export async function createPage(spaceId: string, title: string, adf: unknown): Promise<PageRef> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ spaceId, status: 'current', title, body: { representation: 'atlas_doc_format', value: JSON.stringify(adf) } }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Confluence ${res.status}: ${text.slice(0, 300)}`);
  const body = JSON.parse(text) as { id: string; _links?: { base?: string; webui?: string } };
  return { id: body.id, url: pageUrl(body), reused: false };
}

/** Moves a page to the trash. Missing is fine. */
export async function deletePage(pageId: string): Promise<'deleted' | 'missing'> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { method: 'DELETE' });
  if (res.status === 404) return 'missing';
  if (!res.ok) throw new Error(`Confluence ${res.status}`);
  return 'deleted';
}
