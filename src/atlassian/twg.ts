import api from '@forge/api';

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
