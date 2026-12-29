import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  Ledger,
  LedgerMember,
  PortfolioBook,
  PortfolioMember,
} from "@/shared/model/finance/types";
import type { SyncScope } from "@/shared/sync/syncScope";

export type SyncMutationInput =
  SyncScope | { scope?: SyncScope; pullSince?: number; skipPull?: boolean };

/**
 * Catalog queries keep the raw GET body (`{ ledgers }` / `{ portfolioBooks }`).
 * Older callers also stored a bare array. Either shape must stay iterable.
 */
export function cachedCatalogRows<T>(data: unknown, listKey: string): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const inner = (data as Record<string, unknown>)[listKey];
    if (Array.isArray(inner)) return inner as T[];
  }
  return [];
}

/** Store + RQ list／member caches — poll must see cold-cache shared containers. */
export function sharedPollInputs(queryClient: QueryClient) {
  const s = useFinanceStore.getState();
  const rqLedgers = cachedCatalogRows<Ledger>(
    queryClient.getQueryData(queryKeys.shared.ledgers.list),
    "ledgers",
  );
  const rqBooks = cachedCatalogRows<PortfolioBook>(
    queryClient.getQueryData(queryKeys.shared.portfolio.books),
    "portfolioBooks",
  );
  const rqLedgerMembers: LedgerMember[] = [];
  for (const [, data] of queryClient.getQueriesData({
    queryKey: ["shared", "ledgers", "members"],
  })) {
    rqLedgerMembers.push(...cachedCatalogRows<LedgerMember>(data, "members"));
  }
  const rqPortfolioMembers: PortfolioMember[] = [];
  for (const [, data] of queryClient.getQueriesData({
    queryKey: ["shared", "portfolio", "members"],
  })) {
    rqPortfolioMembers.push(
      ...cachedCatalogRows<PortfolioMember>(data, "members"),
    );
  }
  return {
    ledgers: mergeLwwRows(rqLedgers, s.ledgers || []),
    books: mergeLwwRows(rqBooks, s.portfolioBooks || []),
    ledgerMembers: [...(s.ledgerMembers || []), ...rqLedgerMembers],
    portfolioMembers: [...(s.portfolioMembers || []), ...rqPortfolioMembers],
  };
}

export function resolveSyncScope(
  input: SyncMutationInput | undefined,
): SyncScope {
  if (input === undefined) return "all";
  return typeof input === "string" ? input : (input.scope ?? "all");
}

export function resolveSkipPull(input: SyncMutationInput | undefined): boolean {
  if (input === undefined || typeof input === "string") return false;
  // Explicit heal pullSince always pulls.
  if (input.pullSince !== undefined) return false;
  return !!input.skipPull;
}

/** Persist may restore success rows before the first sync settle. */
export function hasFinanceQuerySuccessCache(queryClient: QueryClient): boolean {
  return queryClient
    .getQueryCache()
    .getAll()
    .some((q) => {
      const root = q.queryKey[0];
      return (
        (root === "personal" || root === "shared") &&
        q.state.status === "success"
      );
    });
}

/** Build MutationInput from triggerSync args. */
export function buildSyncMutationInput(
  scope: SyncScope,
  opts?: { pullSince?: number; skipPull?: boolean },
): SyncMutationInput {
  const resolved =
    scope === "personal" || scope === "ledgers" || scope === "all"
      ? scope
      : "all";
  const wantSkip = !!opts?.skipPull && opts.pullSince === undefined;
  return opts?.pullSince !== undefined || wantSkip
    ? {
        scope: resolved,
        ...(opts?.pullSince !== undefined ? { pullSince: opts.pullSince } : {}),
        ...(wantSkip ? { skipPull: true } : {}),
      }
    : resolved;
}

/**
 * Coalesce an in-flight pending sync with a new trigger.
 * Prefer broader scope / healing pullSince; heal／pull wins over skipPull.
 */
export function mergePendingSyncInput(
  prev: SyncMutationInput,
  next: SyncMutationInput,
): SyncMutationInput {
  const prevScope = resolveSyncScope(prev);
  const resolved = resolveSyncScope(next);
  const prevSince = typeof prev === "string" ? undefined : prev.pullSince;
  const nextSince = typeof next === "string" ? undefined : next.pullSince;
  const wantSkip =
    typeof next !== "string" && !!next.skipPull && next.pullSince === undefined;
  const mergedScope: SyncScope =
    prevScope === "all" ||
    resolved === "all" ||
    (prevScope === "personal" && resolved === "ledgers") ||
    (prevScope === "ledgers" && resolved === "personal")
      ? "all"
      : resolved;
  const mergedSince =
    prevSince === 0 || nextSince === 0
      ? 0
      : nextSince !== undefined
        ? nextSince
        : prevSince;
  const mergedSkip =
    mergedSince === undefined && resolveSkipPull(prev) && wantSkip;
  return mergedSince !== undefined || mergedSkip
    ? {
        scope: mergedScope,
        ...(mergedSince !== undefined ? { pullSince: mergedSince } : {}),
        ...(mergedSkip ? { skipPull: true } : {}),
      }
    : mergedScope;
}
