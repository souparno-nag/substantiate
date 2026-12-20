import { actionCopy, extractionCopy, panelCopy } from '../copy/strings';
import { loadPanel } from '../resolvers/flows';
import type { FlowPorts } from '../resolvers/flows';
import { claimOut, summaryOf } from '../shared/actionResult';
import type { ActionResult } from '../shared/actionResult';

// get-page-claims (brief 12.2): what the panel shows for a page, with the same visibility checks and masking.

/** The page asked for, if the model gave a usable id or page link, else the page the user is on. */
export function pickPage(input: unknown, current: unknown): string | null {
  const given = typeof input === 'string' || typeof input === 'number' ? String(input).trim() : '';
  const id = /^\d{1,20}$/.test(given) ? given : given.match(/\/pages\/(?:edit-v2\/)?(\d{1,20})/)?.[1];
  const here = typeof current === 'string' || typeof current === 'number' ? String(current) : '';
  return id ?? (/^\d{1,20}$/.test(here) ? here : null);
}

export async function getPageClaims(ports: FlowPorts, input: { pageId?: unknown }, currentPage: unknown): Promise<ActionResult> {
  const pageId = pickPage(input.pageId, currentPage);
  if (!pageId) return { summary: actionCopy.noPage };
  const r = await loadPanel(ports, pageId);
  if (!r.ok) return { summary: r.error };
  const { panel } = r;
  const running = panel.check?.status === 'queued' || panel.check?.status === 'running';
  if ((!panel.check || running) && !panel.cards.length) return { summary: running ? panelCopy.progressFinding : actionCopy.notChecked };

  const notices: string[] = [];
  if (running) notices.push(actionCopy.checkRunning);
  if (panel.pageChanged) notices.push(panelCopy.pageChanged);
  if (panel.truncatedAt) notices.push(extractionCopy.truncatedNotice(panel.truncatedAt));
  if (panel.basicReason === 'cap') notices.push(panelCopy.capReached(panel.cap ?? 0));
  if (panel.basicReason === 'llm') notices.push(panelCopy.llmUnavailable);
  return {
    summary: summaryOf(panel.cards),
    claims: panel.cards.map((c) => claimOut(c)),
    ...(panel.check?.mode ? { mode: panel.check.mode } : {}),
    notices,
  };
}
