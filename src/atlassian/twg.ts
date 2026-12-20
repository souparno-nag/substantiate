import api from '@forge/api';
import { describeError } from '../shared/errors';
import { withTimeout } from '../shared/time';

export interface TwgResult {
  status: number;
  data: unknown;
  errors: unknown;
}

// Teamwork Graph is asUser only (brief section 7.4). Call only from resolvers and actions.
async function twg(query: string, variables: Record<string, unknown> | undefined, operationName: string): Promise<TwgResult> {
  const res = await api.asUser().requestTeamworkGraph(query, variables, operationName);
  const body = (await res.json()) as { data?: unknown; errors?: unknown };
  // Errors can arrive with HTTP 200: always report them.
  return { status: res.status, data: body.data ?? null, errors: body.errors ?? null };
}

export const ECHO_QUERY = `query substantiate_echo {
  echo(myString: "Hello World!")
}`;

export const PAGE_OWNERS_QUERY = `query substantiate_pageOwners($id: ID!) {
  confluencePageOwners(id: $id, first: 5) {
    edges { node { __typename ... on AtlassianUser { id } } }
  }
}`;

export const echo = () => twg(ECHO_QUERY, undefined, 'substantiate_echo');

export const pageOwners = (cloudId: string, pageId: string) =>
  twg(PAGE_OWNERS_QUERY, { id: `ari:cloud:confluence:${cloudId}:page/${pageId}` }, 'substantiate_pageOwners');

// ---- Page owners for a check (M7) ----
const USER_ARI = 'ari:cloud:identity::user/';
/** A check waits this long for the graph at most. */
export const OWNERS_TIMEOUT_MS = 4_000;

/** Account ids from a pageOwners answer. Anything unexpected, or any error in the answer, gives none: unknown. */
export function ownerIdsFrom(r: Pick<TwgResult, 'data' | 'errors'>): string[] {
  if (Array.isArray(r.errors) ? r.errors.length : r.errors) return [];
  const edges = (r.data as { confluencePageOwners?: { edges?: unknown } } | null)?.confluencePageOwners?.edges;
  if (!Array.isArray(edges)) return [];
  const ids = edges
    .map((e) => (e as { node?: { id?: unknown } } | null)?.node?.id)
    .filter((id): id is string => typeof id === 'string' && id.startsWith(USER_ARI))
    .map((id) => id.slice(USER_ARI.length))
    .filter((id) => /^[\w:-]{1,128}$/.test(id));
  return Array.from(new Set(ids)).slice(0, 5);
}

/** The page's owners as the user sees them in the Teamwork Graph. Empty means unknown; it never throws or hangs. */
export async function pageOwnerIds(cloudId: string | null, pageId: string): Promise<string[]> {
  if (!cloudId) return [];
  try {
    const ids = ownerIdsFrom(await withTimeout(pageOwners(cloudId, pageId), OWNERS_TIMEOUT_MS));
    console.log('page owners from the graph', pageId, ids.length); // counts only
    return ids;
  } catch (e) {
    console.log('page owners unknown', pageId, describeError(e));
    return [];
  }
}
