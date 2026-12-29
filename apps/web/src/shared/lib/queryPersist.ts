/**
 * Persist TanStack Query personal／shared reads across reloads (per user).
 * Write path stays Zustand dirty buffer + sync push — not a second write-queue.
 */

import type { Persister } from "@tanstack/query-persist-client-core";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import type { Query } from "@tanstack/react-query";

export const RQ_PERSIST_PREFIX = "fin_tank_rq:";

/** 24h — after this, cold start refetches instead of showing stale disk cache. */
export const RQ_PERSIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function rqPersistStorageKey(userId: string | null | undefined): string {
  return `${RQ_PERSIST_PREFIX}${userId && userId.length > 0 ? userId : "anon"}`;
}

export function shouldDehydrateFinanceQuery(query: Query): boolean {
  if (query.state.status !== "success") return false;
  const root = query.queryKey[0];
  return root === "personal" || root === "shared";
}

export function createFinanceQueryPersister(
  userId: string | null | undefined,
): Persister {
  return createSyncStoragePersister({
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
    key: rqPersistStorageKey(userId),
  });
}

/** Remove one user's RQ disk cache (logout optional; force-resync required). */
export function clearFinanceQueryPersist(
  userId: string | null | undefined,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(rqPersistStorageKey(userId));
  } catch {
    // ignore quota / private mode
  }
}
