import { actionCopy, panelCopy } from '../copy/strings';
import { sendToLegal } from '../resolvers/flows';
import type { Actor, FlowPorts } from '../resolvers/flows';
import type { ActionResult } from '../shared/actionResult';

// send-claim-to-legal (brief 12.2): the panel's Send to legal, as the user. Not exposed through MCP.

export async function sendClaimToLegal(ports: FlowPorts, input: { claimId?: unknown; note?: unknown }, actor: Actor): Promise<ActionResult> {
  const id = typeof input.claimId === 'string' ? input.claimId.trim() : '';
  // "c3" is how a text check numbers its claims: those are not stored anywhere.
  if (!id || /^c\d+$/.test(id)) return { summary: actionCopy.legalNeedsPageClaim };
  const r = await sendToLegal(ports, id, input.note, actor);
  return r.ok ? { summary: panelCopy.legalSent(r.issueKey), issue: r.issueKey } : { summary: r.error };
}
