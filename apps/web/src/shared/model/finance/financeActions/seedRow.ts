import type { FundingLocation } from "@/shared/model/finance/types";

/**
 * Soft-delete a row that may exist only in RQ merge (slim store write-buffer).
 * Returns null when nothing to change (missing and no seed, or already deleted).
 */
export function softDeleteRow<
  T extends { id: string; updated_at: number; is_deleted: number },
>(
  list: readonly T[],
  id: string,
  seed?: T | null,
  now: number = Date.now(),
): { next: T[]; prev: T } | null {
  const idx = list.findIndex((r) => r.id === id);
  if (idx >= 0) {
    const prev = list[idx];
    if (prev.is_deleted === 1) return null;
    const next = list.slice();
    next[idx] = { ...prev, is_deleted: 1, updated_at: now };
    return { next, prev };
  }
  if (seed?.id === id && seed.is_deleted !== 1) {
    return {
      next: [...list, { ...seed, is_deleted: 1, updated_at: now }],
      prev: seed,
    };
  }
  return null;
}

/** Resolve an entity from store or RQ merge seed. */
export function resolveRow<T extends { id: string; is_deleted?: number }>(
  list: readonly T[],
  id: string,
  seed?: T | null,
): T | undefined {
  const fromStore = list.find((r) => r.id === id);
  if (fromStore) return fromStore;
  if (seed?.id === id && seed.is_deleted !== 1) return seed;
  return undefined;
}

/** Ensure a funding row is in the write-buffer so balance bumps apply. */
export function withFundingRow(
  locs: FundingLocation[],
  funding: FundingLocation,
): FundingLocation[] {
  if (locs.some((f) => f.id === funding.id)) return locs;
  return [...locs, funding];
}
