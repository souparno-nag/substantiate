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

// ---- Claims panel (M2) ----
const ACCEPT = { Accept: 'application/json' };
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export interface PageData {
  id: string;
  title: string;
  version: number;
  ownerId: string | null;
  adf: unknown;
  url: string | null;
}
export class ConfluenceError extends Error {
  constructor(public status: number) {
    super(`Confluence ${status}`);
  }
}

/** Reads the latest version of a page with its ADF body, as the user (so they must be able to see it; brief 7.3). */
export async function getPage(pageId: string): Promise<PageData> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`, { headers: ACCEPT });
  if (!res.ok) throw new ConfluenceError(res.status);
  const b = (await res.json()) as {
    id: string;
    title: string;
    ownerId?: string;
    version?: { number: number };
    body?: { atlas_doc_format?: { value?: string } };
    _links?: { base?: string; webui?: string };
  };
  const raw = b.body?.atlas_doc_format?.value;
  return {
    id: String(b.id),
    title: b.title,
    version: b.version?.number ?? 1,
    ownerId: b.ownerId ?? null,
    adf: raw ? JSON.parse(raw) : { type: 'doc', version: 1, content: [] },
    url: pageUrl(b),
  };
}

/** Current version number of a page, read by the app (the byline title is the same for everyone). Null if it can't be read. */
export async function getPageVersion(pageId: string, as: 'app' | 'user' = 'app'): Promise<number | null> {
  const client = as === 'app' ? api.asApp() : api.asUser();
  const res = await client.requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: ACCEPT });
  if (!res.ok) return null;
  return ((await res.json()) as { version?: { number?: number } }).version?.number ?? null;
}

/** Saves new ADF as the user. status 409 means the page changed since it was read. */
export async function updatePage(page: { id: string; title: string; version: number }, adf: unknown, message: string): Promise<{ ok: boolean; status: number; version: number | null }> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${page.id}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      id: page.id,
      status: 'current',
      title: page.title,
      body: { representation: 'atlas_doc_format', value: JSON.stringify(adf) },
      version: { number: page.version + 1, message },
    }),
  });
  if (!res.ok) return { ok: false, status: res.status, version: null };
  const b = (await res.json()) as { version?: { number?: number } };
  return { ok: true, status: res.status, version: b.version?.number ?? page.version + 1 };
}

/** App-authored inline comment (asApp, brief 7.4). Returns the comment id, or 'failed' when Confluence can't anchor it (brief 10.1). */
export async function createPinnedComment(pageId: string, anchor: { anchorText: string; matchIndex: number; matchCount: number }, storageBody: string): Promise<string> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/inline-comments`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      pageId,
      body: { representation: 'storage', value: storageBody },
      inlineCommentProperties: { textSelection: anchor.anchorText, textSelectionMatchCount: anchor.matchCount, textSelectionMatchIndex: anchor.matchIndex },
    }),
  });
  if (!res.ok) return 'failed';
  try {
    const id = (await res.json()) as { id?: string | number };
    return id.id === undefined ? 'failed' : String(id.id);
  } catch {
    return 'failed';
  }
}

/** Missing is fine. */
export async function deletePinnedComment(commentId: string): Promise<void> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/inline-comments/${commentId}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new ConfluenceError(res.status);
}

export interface PageTitle {
  id: string;
  title: string;
  url: string | null;
}
/** Titles of the pages the user can see; pages they can't see are simply absent (the ledger's visibility filter). */
export async function getPageTitles(ids: string[]): Promise<Map<string, PageTitle>> {
  const out = new Map<string, PageTitle>();
  const pageIds = ids.filter((id) => /^\d+$/.test(id));
  for (let i = 0; i < pageIds.length; i += 100) {
    const chunk = pageIds.slice(i, i + 100).join(',');
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages?id=${chunk}&limit=100`, { headers: ACCEPT });
    if (!res.ok) throw new ConfluenceError(res.status);
    const b = (await res.json()) as { results: Array<{ id: string; title: string; _links?: { webui?: string } }>; _links?: { base?: string } };
    for (const p of b.results) out.set(String(p.id), { id: String(p.id), title: p.title, url: b._links?.base && p._links?.webui ? `${b._links.base}${p._links.webui}` : null });
  }
  return out;
}

export interface PageMeta {
  id: string;
  title: string;
  version: number;
  url: string | null;
}
/** Title, version and link of a page as the user (a 404 or 403 means they can't see it: null). */
export async function getPageMeta(pageId: string): Promise<PageMeta | null> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: ACCEPT });
  if (!res.ok) return null;
  const b = (await res.json()) as { id: string; title: string; version?: { number?: number }; _links?: { base?: string; webui?: string } };
  return { id: String(b.id), title: b.title, version: b.version?.number ?? 1, url: pageUrl(b) };
}

// ---- Tripwires (asApp: there is no user in a trigger, the hourly job or a consumer; brief 7.4) ----

/** The page's owner, or `found: false` when the page is trashed, deleted or hidden from the app. */
export async function getPageOwner(pageId: string): Promise<{ found: boolean; ownerId: string | null }> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}`, { headers: ACCEPT });
  if (res.status === 403 || res.status === 404) return { found: false, ownerId: null };
  if (!res.ok) throw new ConfluenceError(res.status);
  const page = (await res.json()) as { ownerId?: string; status?: string };
  if (page.status && page.status !== 'current') return { found: false, ownerId: null };
  return { found: true, ownerId: page.ownerId ?? null };
}

/** Posts a footer comment (ADF). False when Confluence refuses; the changes then stay waiting. */
export async function createFooterComment(pageId: string, adf: unknown): Promise<boolean> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/footer-comments`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ pageId, body: { representation: 'atlas_doc_format', value: JSON.stringify(adf) } }),
  });
  if (!res.ok) console.error('footer comment refused', pageId, res.status);
  return res.ok;
}

/** A pinned comment as it is now, or null when it has been deleted. */
export async function getPinnedComment(commentId: string): Promise<{ version: number; body: string } | null> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/inline-comments/${commentId}?body-format=storage`, { headers: ACCEPT });
  if (res.status === 404) return null;
  if (!res.ok) throw new ConfluenceError(res.status);
  const c = (await res.json()) as { version?: { number?: number }; body?: { storage?: { value?: string } } };
  return { version: c.version?.number ?? 1, body: c.body?.storage?.value ?? '' };
}

/** False when Confluence refuses, for example because the text the comment was pinned to is gone. */
export async function updatePinnedComment(commentId: string, version: number, storageBody: string): Promise<boolean> {
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/inline-comments/${commentId}`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ version: { number: version + 1 }, body: { representation: 'storage', value: storageBody } }),
  });
  if (!res.ok) console.error('pinned comment not updated', commentId, res.status);
  return res.ok;
}
