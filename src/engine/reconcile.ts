// Re-checks keep a claim's state, legal issue key, pinned comment and user bindings (brief 8, claim_hash).
// This pairs freshly extracted claims with the rows already stored for the page.

export interface StoredClaimRef {
  id: string;
  claimHash: string;
  matchIndex: number | null;
}
export interface ReconcileResult {
  /** For each incoming claim (same order as the input): the existing row id it continues, or null for a new claim. */
  existingIdFor: Array<string | null>;
  /** Stored rows with no counterpart any more (the claim is gone from the page). */
  deleteIds: string[];
}

/**
 * Pairs by claim_hash. When a page repeats a claim, the k-th occurrence in the new check continues the
 * k-th stored row, with stored rows ordered by match_index then id.
 */
export function reconcileClaims(stored: StoredClaimRef[], incomingHashes: string[]): ReconcileResult {
  const byHash = new Map<string, StoredClaimRef[]>();
  for (const s of [...stored].sort((a, b) => (a.matchIndex ?? 0) - (b.matchIndex ?? 0) || a.id.localeCompare(b.id))) {
    const list = byHash.get(s.claimHash) ?? [];
    list.push(s);
    byHash.set(s.claimHash, list);
  }
  const used = new Set<string>();
  const existingIdFor = incomingHashes.map((h) => {
    const row = byHash.get(h)?.shift();
    if (!row) return null;
    used.add(row.id);
    return row.id;
  });
  return { existingIdFor, deleteIds: stored.filter((s) => !used.has(s.id)).map((s) => s.id) };
}
