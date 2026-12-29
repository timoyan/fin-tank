/**
 * Last-write-wins overlay for RQ reads + store arrays.
 *
 * Server rows are the base truth; the store array keeps optimistic echo for a
 * local edit that has not been pushed yet. The comparator matches
 * `mergeServer.ts` — a server row wins only when its `updated_at` is strictly
 * greater than the local row's, so ties keep the local row and a row's
 * `updated_at` never moves backwards.
 *
 * Output order is not guaranteed: an empty server list returns store order;
 * a non-empty merge follows Map insertion (store first, then server-only ids).
 * Callers that care about display order must sort/group themselves.
 */
function asRows<T>(value: readonly T[] | null | undefined): readonly T[] {
  return Array.isArray(value) ? value : [];
}

export function mergeLwwRows<T extends { id: string; updated_at: number }>(
  server: readonly T[] | null | undefined,
  store: readonly T[] | null | undefined,
): T[] {
  const serverRows = asRows(server);
  const storeRows = asRows(store);
  if (serverRows.length === 0) return storeRows.slice();

  const merged = new Map<string, T>();
  for (const local of storeRows) merged.set(local.id, local);
  for (const incoming of serverRows) {
    const local = merged.get(incoming.id);
    if (!local || incoming.updated_at > local.updated_at) {
      merged.set(incoming.id, incoming);
    }
  }
  return Array.from(merged.values());
}
