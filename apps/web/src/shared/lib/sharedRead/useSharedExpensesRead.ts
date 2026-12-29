import {
  keepPreviousData,
  useInfiniteQuery,
  useQueries,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { api } from "@/shared/api/apiClient";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import {
  EMPTY_LEDGER_EXPENSES,
  type RawRow,
  type SharedQueryResult,
  toLedgerExpense,
} from "@/shared/lib/sharedRead/mapSharedRows";
import type { LedgerExpense } from "@/shared/model/finance/types";

type ExpensePage = { expenses: LedgerExpense[]; nextCursor?: string };

export type SharedExpensesQueryResult = {
  value: LedgerExpense[];
  loading: boolean;
  error: string | null;
  hasNextPage: boolean;
  fetchNextPage: () => void;
};

/** FlatMap expense pages; skip holes／pages missing `expenses` (stale cache shapes). */
function flattenExpensePages(
  pages: readonly ExpensePage[] | null | undefined,
): LedgerExpense[] {
  if (!pages || pages.length === 0) return EMPTY_LEDGER_EXPENSES;
  // useQuery returning InfiniteData under an infinite key nests once — unwrap.
  const first = pages[0] as ExpensePage & { pages?: ExpensePage[] };
  if (
    pages.length === 1 &&
    first &&
    typeof first === "object" &&
    Array.isArray(first.pages)
  ) {
    return flattenExpensePages(first.pages);
  }
  const out: LedgerExpense[] = [];
  for (const page of pages) {
    const rows = page?.expenses;
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row && typeof row === "object" && row.ledger_id != null)
        out.push(row);
    }
  }
  return out.length > 0 ? out : EMPTY_LEDGER_EXPENSES;
}

async function fetchLedgerExpensePage(
  ledgerId: string,
  cursor = "",
): Promise<ExpensePage> {
  const suffix = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  const data = await api
    .get(`ledgers/${ledgerId}/expenses${suffix}`)
    .json<{ expenses?: RawRow[]; nextCursor?: string }>();
  return {
    expenses: (data.expenses || []).map(toLedgerExpense),
    nextCursor: data.nextCursor,
  };
}

/**
 * GET /api/ledgers/:ledgerId/expenses — keyset pages under one cache key, so a
 * `["shared"]` invalidate refetches the pages actually held.
 */
export function useSharedLedgerExpensesQuery(
  ledgerId: string | null,
  enabled = true,
): SharedExpensesQueryResult {
  const query = useInfiniteQuery({
    queryKey: queryKeys.shared.ledgers.expenses(ledgerId ?? ""),
    queryFn: async ({ pageParam }) =>
      fetchLedgerExpensePage(ledgerId ?? "", String(pageParam || "")),
    initialPageParam: "",
    getNextPageParam: (last: ExpensePage) => last.nextCursor ?? undefined,
    enabled: enabled && ledgerId != null,
    placeholderData: keepPreviousData,
  });

  const value = useMemo(
    () => flattenExpensePages(query.data?.pages),
    [query.data],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage: advance } = query;
  const fetchNextPage = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void advance();
  }, [hasNextPage, isFetchingNextPage, advance]);

  return {
    value,
    // Keep the last good pages visible: only the very first load blanks.
    loading: query.isLoading,
    error: query.isError ? "無法載入帳本支出" : null,
    hasNextPage,
    fetchNextPage,
  };
}

export type MergedLedgerExpensesResult = SharedQueryResult<LedgerExpense[]> & {
  hasNextPage: boolean;
  fetchNextPage: () => void;
};

/**
 * Query + LWW overlay for one ledger's expenses. Pages flatten before the
 * merge, so an expense that exists only in the store still appears.
 */
export function useMergedLedgerExpenses(
  store: readonly LedgerExpense[],
  ledgerId: string | null,
  enabled = true,
): MergedLedgerExpensesResult {
  const query = useSharedLedgerExpensesQuery(ledgerId, enabled);
  const value = useMemo(() => {
    if (!ledgerId) return EMPTY_LEDGER_EXPENSES;
    const serverScoped = query.value.filter((e) => e?.ledger_id === ledgerId);
    const scoped = store.filter((e) => e?.ledger_id === ledgerId);
    return mergeLwwRows(serverScoped, scoped);
  }, [query.value, store, ledgerId]);
  return {
    value,
    loading: query.loading,
    error: query.error,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}

/** Cap parallel expense queries (dashboard strip / list preview). */
export const MAX_LEDGER_EXPENSE_BATCH = 5;

type ExpenseInfiniteData = { pages: ExpensePage[]; pageParams: unknown[] };

/**
 * Fetch first-page expenses for a fixed set of ledgers (≤5).
 * Uses a `expensesPreview` key so `useQueries` never shares a queryFn with
 * `useInfiniteQuery` (which would nest InfiniteData as a page and wipe the list).
 * Seeds the infinite key only when it is empty so detail can reuse page 0.
 */
export function useMergedLedgerExpensesForLedgers(
  store: readonly LedgerExpense[],
  ledgerIds: readonly string[],
  enabled = true,
): SharedQueryResult<LedgerExpense[]> {
  const queryClient = useQueryClient();
  const cappedIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of ledgerIds) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= MAX_LEDGER_EXPENSE_BATCH) break;
    }
    return out;
  }, [ledgerIds]);

  const combined = useQueries({
    queries: cappedIds.map((ledgerId) => ({
      queryKey: queryKeys.shared.ledgers.expensesPreview(ledgerId),
      queryFn: async (): Promise<ExpensePage> => {
        const page = await fetchLedgerExpensePage(ledgerId);
        const infiniteKey = queryKeys.shared.ledgers.expenses(ledgerId);
        const existing =
          queryClient.getQueryData<ExpenseInfiniteData>(infiniteKey);
        if (!existing?.pages?.length) {
          queryClient.setQueryData<ExpenseInfiniteData>(infiniteKey, {
            pages: [page],
            pageParams: [""],
          });
        }
        return page;
      },
      enabled: enabled && ledgerId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      data: results.flatMap((q) => {
        const page = q.data as ExpensePage | undefined;
        return flattenExpensePages(page ? [page] : undefined);
      }),
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (cappedIds.length === 0) return EMPTY_LEDGER_EXPENSES;
    const idSet = new Set(cappedIds);
    const serverScoped = combined.data.filter((e) =>
      idSet.has(e?.ledger_id ?? ""),
    );
    const scopedStore = store.filter((e) => idSet.has(e?.ledger_id ?? ""));
    return mergeLwwRows(serverScoped, scopedStore);
  }, [combined.data, store, cappedIds]);

  return {
    value,
    loading: enabled && cappedIds.length > 0 && combined.isLoading,
    error: combined.isError ? "無法載入帳本支出" : null,
  };
}
