import { actionCopy, ledgerCopy } from '../copy/strings';
import { tokens } from '../engine/bind';
import { libraryRows } from '../resolvers/ledgerFlows';
import type { LedgerPorts, LibraryRow } from '../resolvers/ledgerFlows';
import type { ActionResult } from '../shared/actionResult';

// list-approved-claims (brief 12.2): the Library tab's approved wording, with whether its evidence still supports it.

const STATUS: Record<LibraryRow['status'], string> = {
  supported: ledgerCopy.statusSupported,
  changed: ledgerCopy.statusChanged,
  unused: ledgerCopy.statusUnused,
  retired: ledgerCopy.statusRetired,
};

export async function listApprovedClaims(ports: LedgerPorts, input: { topic?: unknown }): Promise<ActionResult> {
  const rows = (await libraryRows(ports)).filter((r) => r.status !== 'retired');
  if (!rows.length) return { summary: actionCopy.approvedNone, claims: [] };
  const topic = typeof input.topic === 'string' ? input.topic.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
  const words = tokens(topic);
  const about = words.length ? rows.filter((r) => words.every((w) => tokens(`${r.wording} ${r.typeLabel} ${r.evidence}`).includes(w))) : rows;
  // A topic the model made up ("launch post") should not hide the library.
  const shown = about.length ? about : rows;
  return {
    summary: !words.length ? actionCopy.approvedCount(rows.length) : about.length ? actionCopy.approvedMatching(about.length, topic) : actionCopy.approvedNoMatch(topic, rows.length),
    claims: shown.map((r) => ({
      claim: r.wording,
      type: r.type,
      status: STATUS[r.status],
      approvedOn: r.approvedAt?.slice(0, 10) ?? null,
      evidence: [
        ...r.registerTitles.map((label) => ({ source: 'register' as const, label, value: '', asOf: null, url: null })),
        ...(r.jiraItems ? [{ source: 'jira' as const, label: ledgerCopy.jiraRefs(r.jiraItems), value: '', asOf: null, url: null }] : []),
      ],
    })),
  };
}
