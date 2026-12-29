/**
 * LWW merge for shared member rosters (composite identity, hard-delete).
 *
 * Unlike `mergeLwwRows`, an empty successful server snapshot must win over
 * stale store-only rows (members have no `is_deleted` tombstone).
 */

export type MemberRosterRow = {
  updated_at: number;
};

export function memberCompositeId(containerId: string, userId: string): string {
  return `${containerId}:${userId}`;
}

/**
 * @param serverSuccess - query settled successfully for this container (incl. empty)
 * @param keyOf - composite id extractor
 */
export function mergeMemberRosterRows<T extends MemberRosterRow>(
  server: readonly T[],
  store: readonly T[],
  keyOf: (row: T) => string,
  serverSuccess: boolean,
): T[] {
  if (!serverSuccess) {
    return store.slice();
  }

  const merged = new Map<string, T>();
  for (const incoming of server) {
    merged.set(keyOf(incoming), incoming);
  }
  for (const local of store) {
    const key = keyOf(local);
    const remote = merged.get(key);
    if (!remote) continue; // drop store-only after successful snapshot
    if (local.updated_at >= remote.updated_at) {
      merged.set(key, local);
    }
  }
  return Array.from(merged.values());
}
