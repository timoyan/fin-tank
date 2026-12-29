import { useMemo } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import {
  EMPTY_LEDGER_CATEGORIES,
  EMPTY_LEDGERS,
  ledgerCategoriesFromApi,
  ledgersFromApi,
  type SharedQueryResult,
} from "@/shared/lib/sharedRead/mapSharedRows";
import { useMergedReadQuery } from "@/shared/lib/useMergedReadQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type { Ledger, LedgerCategory } from "@/shared/model/finance/types";

/** GET /api/ledgers */
export function useSharedLedgersQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.shared.ledgers.list,
    "ledgers",
    ledgersFromApi,
    "無法載入共享帳本",
    EMPTY_LEDGERS,
    enabled,
  );
}

/** GET /api/ledgers/:ledgerId/categories */
export function useSharedLedgerCategoriesQuery(
  ledgerId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.ledgers.categories(ledgerId ?? ""),
    `ledgers/${ledgerId ?? ""}/categories`,
    ledgerCategoriesFromApi,
    "無法載入帳本科目",
    EMPTY_LEDGER_CATEGORIES,
    enabled && ledgerId != null,
  );
}

/** Query + LWW overlay for the accessible shared ledger list. */
export function useMergedSharedLedgers(
  store: readonly Ledger[],
  enabled = true,
): SharedQueryResult<Ledger[]> {
  return useMergedReadQuery(useSharedLedgersQuery, store, enabled);
}

/**
 * Query + LWW overlay for one ledger's categories. The store array is filtered
 * to the ledger *before* merging — an unfiltered array would re-admit other
 * ledgers' rows into a scoped result.
 */
export function useMergedLedgerCategories(
  store: readonly LedgerCategory[],
  ledgerId: string | null,
  enabled = true,
): SharedQueryResult<LedgerCategory[]> {
  const query = useSharedLedgerCategoriesQuery(ledgerId, enabled);
  const value = useMemo(() => {
    if (!ledgerId) return EMPTY_LEDGER_CATEGORIES;
    // Also filter server rows: usePersonalGetQuery may keepPreviousData while
    // the key transitions, briefly yielding another ledger's categories.
    const serverScoped = query.value.filter((c) => c.ledger_id === ledgerId);
    const scoped = store.filter((c) => c.ledger_id === ledgerId);
    return mergeLwwRows(serverScoped, scoped);
  }, [query.value, store, ledgerId]);
  return { value, loading: query.loading, error: query.error };
}
