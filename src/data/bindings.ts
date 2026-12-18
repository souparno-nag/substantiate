import type { Binding, RefKind } from '../engine/types';
import { placeholders } from './guard';
import { exec, query } from './sql';

interface Row {
  claim_id: string;
  ref_kind: string;
  ref_id: string;
  source: string;
}
const toBinding = (r: Row): Binding => ({ refKind: r.ref_kind as RefKind, refId: String(r.ref_id), source: r.source as Binding['source'] });

export async function listBindings(claimId: string): Promise<Binding[]> {
  return (await query<Row>('SELECT * FROM bindings WHERE claim_id = ?', [claimId])).map(toBinding);
}

export async function listBindingsFor(claimIds: string[]): Promise<Map<string, Binding[]>> {
  const out = new Map<string, Binding[]>();
  if (!claimIds.length) return out;
  for (const r of await query<Row>(`SELECT * FROM bindings WHERE claim_id IN (${placeholders(claimIds.length)})`, claimIds)) {
    const list = out.get(r.claim_id) ?? [];
    list.push(toBinding(r));
    out.set(r.claim_id, list);
  }
  return out;
}

/** Replaces all of a claim's bindings (one DELETE, then one INSERT per row; the table has no foreign keys). */
export async function replaceBindings(claimId: string, bindings: Binding[]): Promise<void> {
  await exec('DELETE FROM bindings WHERE claim_id = ?', [claimId]);
  const seen = new Set<string>();
  for (const b of bindings) {
    const key = `${b.refKind}:${b.refId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    await exec('INSERT INTO bindings (claim_id, ref_kind, ref_id, source) VALUES (?, ?, ?, ?)', [claimId, b.refKind, b.refId, b.source]);
  }
}

export async function deleteBindingsFor(claimIds: string[]): Promise<void> {
  if (!claimIds.length) return;
  await exec(`DELETE FROM bindings WHERE claim_id IN (${placeholders(claimIds.length)})`, claimIds);
}

/** The reverse index (brief 10.5): which claims depend on this issue, version, evidence entry or library entry? */
export async function claimIdsByRef(kind: RefKind, refId: string): Promise<string[]> {
  return (await query<{ claim_id: string }>('SELECT claim_id FROM bindings WHERE ref_kind = ? AND ref_id = ?', [kind, refId])).map((r) => r.claim_id);
}
