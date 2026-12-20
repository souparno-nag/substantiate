import { actionCopy, panelCopy } from '../copy/strings';
import type { insertCheck } from '../data/checks';
import { flattenAdf } from '../engine/adf';
import type { Pool } from '../engine/bind';
import { claimHash } from '../engine/hash';
import type { Binding, FlatDoc } from '../engine/types';
import { assessClaims, findClaims } from '../jobs/assess';
import type { FoundClaims } from '../jobs/assess';
import { toRecord } from '../jobs/checkWorker';
import type { Deps, JiraPort, Store } from '../jobs/ports';
import type { Actor } from '../resolvers/flows';
import { claimOut, summaryOf } from '../shared/actionResult';
import type { ActionResult } from '../shared/actionResult';
import { isConsentError } from '../shared/errors';
import { buildCard, sortCards } from '../shared/panel';
import type { CardDTO } from '../shared/panel';

// check-text-claims (brief 7.3 flow 4, 12.2): the same engine as the page check, synchronously and with the user's
// own Jira permissions. Writes one `checks` row (kind `text`, the text itself is not stored); touches no page.

export interface CheckTextPorts {
  now(): string;
  newId(): string;
  store: Pick<Store, 'countAiChecksSince' | 'finishCheck' | 'listEvidence' | 'listApproved' | 'loadSettings'> & { insertCheck: typeof insertCheck };
  jira: JiraPort; // asUser
  llm: Deps['llm'];
}

/** Actions are stopped after 25 s. Giving up on a slow model call here leaves room for a basic check and Jira. */
export const LLM_TIMEOUT_MS = 12_000;
const SUPPORTED_REGIONS = ['EU', 'US'];

/** Cuts at the last space, so a number or word is never read half. */
export function cutText(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const head = text.slice(0, max);
  const space = /\s/.test(text[max]) ? max : head.search(/\s\S*$/);
  return { text: (space > 0 ? head.slice(0, space) : head).trimEnd(), truncated: true };
}

/** Plain text as the engine reads a page: one block per line, with hard-wrapped lines joined so no claim is split. */
export function flatFromText(text: string): FlatDoc {
  const blocks: string[] = [];
  let open = false; // the previous line may continue
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    if (line && open && /^[\p{Ll}\d]/u.test(line)) blocks[blocks.length - 1] += ` ${line}`;
    else if (line) blocks.push(line);
    open = !!line && !/[.!?:;]$/.test(line);
  }
  return flattenAdf({ type: 'doc', version: 1, content: blocks.map((b) => ({ type: 'paragraph', content: [{ type: 'text', text: b }] })) });
}

/** The markets asked for. Inputs come from a model: unknown names are reported, nothing usable means the site setting. */
export function pickRegions(input: unknown, site: string[]): { regions: string[]; unknown: string[] } {
  const asked = typeof input === 'string' ? input.split(/[,;/\s]+/).map((r) => r.trim().toUpperCase()).filter(Boolean) : [];
  const regions = SUPPORTED_REGIONS.filter((r) => asked.includes(r));
  return { regions: regions.length ? regions : site, unknown: asked.filter((r) => !SUPPORTED_REGIONS.includes(r)).slice(0, 5).map((r) => r.slice(0, 20)) };
}

/** Jira reads that give nothing instead of failing the whole check, and remember that they did. */
function tolerant(jira: JiraPort): { jira: JiraPort; failed: () => boolean } {
  let failed = false;
  const soft = <T>(p: Promise<T[]>): Promise<T[]> =>
    p.catch((e: unknown) => {
      if (isConsentError(e)) throw e;
      failed = true;
      return [];
    });
  return {
    failed: () => failed,
    jira: {
      searchCandidates: (s, p) => soft(jira.searchCandidates(s, p)),
      listEpicSubjects: (p) => jira.listEpicSubjects(p), // only a hint for the model; findClaims copes without it
      getItems: (ids) => soft(jira.getItems(ids)),
      getProjectVersions: (k) => soft(jira.getProjectVersions(k)),
      getVersionsByIds: (ids) => soft(jira.getVersionsByIds(ids)),
    },
  };
}

/** Approved wording can be bound to a work item this person can't see: say so instead of only "nothing found". */
function withHidden(card: CardDTO, bindings: Binding[], pool: Pool): CardDTO {
  if (!bindings.some((b) => b.refKind === 'jira_issue' && !pool.items.some((i) => i.id === b.refId))) return card;
  return {
    ...card,
    hasHidden: true,
    reason: actionCopy.hiddenEvidence,
    rewrite: null,
    suggestion: null,
    lines: [...card.lines, { source: 'jira', label: panelCopy.hiddenEvidence, value: '', asOf: null, url: null, hidden: true }],
  };
}

export async function checkText(ports: CheckTextPorts, input: { text?: unknown; regions?: unknown }, actor: Actor): Promise<ActionResult> {
  const { store } = ports;
  const raw = typeof input.text === 'string' ? input.text.trim() : '';
  if (!raw) return { summary: actionCopy.noText };
  const nowIso = ports.now();
  const [site, register, library] = await Promise.all([store.loadSettings(), store.listEvidence(), store.listApproved()]);
  const { regions, unknown } = pickRegions(input.regions, site.regions);
  const settings = { ...site, regions };
  const { text, truncated } = cutText(raw, settings.maxTextChars);

  const checkId = ports.newId();
  await store.insertCheck({ id: checkId, contentId: 'text', contentKind: 'text', contentVersion: null, flatJson: null, requestedBy: actor.accountId, ownerIds: null, startedAt: nowIso });
  const reads = tolerant(ports.jira);
  let found: FoundClaims | null = null;
  // Tokens and mode are recorded whatever happens next: a spent model call counts towards the daily cap.
  const finish = (ok: boolean) =>
    store.finishCheck(checkId, {
      status: ok ? 'done' : 'failed',
      mode: found?.mode ?? null,
      error: ok ? null : 'The check did not finish.',
      model: found?.mode === 'ai' ? settings.llmModel : null,
      tokensIn: found?.tokensIn ?? null,
      tokensOut: found?.tokensOut ?? null,
      finishedAt: ports.now(),
    });

  let cards: CardDTO[];
  try {
    found = await findClaims({ store, jira: reads.jira, llm: ports.llm }, { title: actionCopy.draftTitle, flat: flatFromText(text), nowIso, settings, register, llmTimeoutMs: LLM_TIMEOUT_MS });
    await finish(true); // before the Jira reads, in case those run into the 25 s limit
    const { assessed, pool } = await assessClaims(reads.jira, found.claims, { today: nowIso.slice(0, 10), settings, register, library });
    cards = assessed.map(({ claim, bindings, bundle, result }, i) => {
      const record = toRecord(claim, claimHash(claim.claimText, claim.type), bundle, result, bindings, { id: `c${i + 1}`, checkId, contentId: 'text', contentVersion: null, nowIso });
      const lib = library.find((l) => l.id === record.libraryId);
      const card = buildCard(record, null, lib ? { by: lib.approvedBy ?? null, at: lib.approvedAt ?? null } : null);
      return reads.failed() ? card : withHidden(card, bindings, pool);
    });
  } catch (e) {
    await finish(false).catch(() => undefined);
    throw e;
  }

  const notices: string[] = [];
  if (truncated) notices.push(actionCopy.truncated(settings.maxTextChars));
  if (found.basicReason === 'cap') notices.push(panelCopy.capReached(settings.dailyCheckCap));
  if (found.basicReason === 'llm') notices.push(panelCopy.llmUnavailable);
  if (reads.failed()) notices.push(actionCopy.jiraUnavailable);
  if (unknown.length) notices.push(actionCopy.unknownRegion(unknown.join(', '), regions.join(' + ')));
  return { summary: summaryOf(cards), claims: sortCards(cards).map((c) => claimOut(c)), mode: found.mode, notices };
}
