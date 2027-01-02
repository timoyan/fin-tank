import { keepPreviousData, useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/shared/api/apiClient";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import {
  capitalEventsFromApi,
  EMPTY_CAPITAL_EVENTS,
  EMPTY_PORTFOLIO_BOOKS,
  EMPTY_PORTFOLIO_HOLDINGS,
  portfolioBooksFromApi,
  portfolioHoldingsFromApi,
  type SharedQueryResult,
} from "@/shared/lib/sharedRead/mapSharedRows";
import { useMergedReadQuery } from "@/shared/lib/useMergedReadQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type {
  PortfolioBook,
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookTrade,
  PortfolioCapitalEvent,
} from "@/shared/model/finance/types";

/** GET /api/portfolio-books */
export function useSharedPortfolioBooksQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.shared.portfolio.books,
    "portfolio-books",
    portfolioBooksFromApi,
    "無法載入共享投資簿",
    EMPTY_PORTFOLIO_BOOKS,
    enabled,
  );
}

/** GET /api/portfolio-books/:bookId/capital-events */
export function useSharedBookCapitalEventsQuery(
  bookId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.portfolio.capitalEvents(bookId ?? ""),
    `portfolio-books/${bookId ?? ""}/capital-events`,
    capitalEventsFromApi,
    "無法載入資本明細",
    EMPTY_CAPITAL_EVENTS,
    enabled && bookId != null,
  );
}

/** Query + LWW overlay for the accessible shared portfolio book list. */
export function useMergedSharedPortfolioBooks(
  store: readonly PortfolioBook[],
  enabled = true,
): SharedQueryResult<PortfolioBook[]> {
  return useMergedReadQuery(useSharedPortfolioBooksQuery, store, enabled);
}

/** Query + LWW overlay for one book's capital events (scoped before merge). */
export function useMergedBookCapitalEvents(
  store: readonly PortfolioCapitalEvent[],
  bookId: string | null,
  enabled = true,
): SharedQueryResult<PortfolioCapitalEvent[]> {
  const query = useSharedBookCapitalEventsQuery(bookId, enabled);
  const value = useMemo(() => {
    if (!bookId) return EMPTY_CAPITAL_EVENTS;
    const serverScoped = query.value.filter((e) => e.book_id === bookId);
    const scoped = store.filter((e) => e.book_id === bookId);
    return mergeLwwRows(serverScoped, scoped);
  }, [query.value, store, bookId]);
  return { value, loading: query.loading, error: query.error };
}

/**
 * Fetch capital events for a fixed set of books (dashboard strip, ≤5).
 * Each book uses the same query key as `useMergedBookCapitalEvents`, so opening
 * `/share` reuses the cache.
 */
export function useMergedCapitalEventsForBooks(
  store: readonly PortfolioCapitalEvent[],
  bookIds: readonly string[],
  enabled = true,
): SharedQueryResult<PortfolioCapitalEvent[]> {
  const combined = useQueries({
    queries: bookIds.map((bookId) => ({
      queryKey: queryKeys.shared.portfolio.capitalEvents(bookId),
      queryFn: async () =>
        api.get(`portfolio-books/${bookId}/capital-events`).json(),
      enabled: enabled && bookId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      data: results.flatMap((q) => capitalEventsFromApi(q.data)),
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (bookIds.length === 0) return EMPTY_CAPITAL_EVENTS;
    const idSet = new Set(bookIds);
    const scopedStore = store.filter((e) => idSet.has(e.book_id));
    return mergeLwwRows(combined.data, scopedStore);
  }, [combined.data, store, bookIds]);

  return {
    value,
    loading: enabled && combined.isLoading,
    error: combined.isError ? "無法載入資本明細" : null,
  };
}

/** GET /api/portfolio-books/:bookId/holdings */
export function useSharedBookHoldingsQuery(
  bookId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.portfolio.holdings(bookId ?? ""),
    `portfolio-books/${bookId ?? ""}/holdings`,
    portfolioHoldingsFromApi,
    "無法載入投資持倉",
    EMPTY_PORTFOLIO_HOLDINGS,
    enabled && bookId != null,
  );
}

/** Query + LWW overlay for one book's instruments, positions, and trades. */
export function useMergedPortfolioHoldings(opts: {
  bookId: string | null;
  storeInstruments: readonly PortfolioBookInstrument[];
  storePositions: readonly PortfolioBookPosition[];
  storeTrades: readonly PortfolioBookTrade[];
  enabled?: boolean;
}): SharedQueryResult<{
  instruments: PortfolioBookInstrument[];
  positions: PortfolioBookPosition[];
  trades: PortfolioBookTrade[];
}> {
  const {
    bookId,
    storeInstruments,
    storePositions,
    storeTrades,
    enabled = true,
  } = opts;
  const query = useSharedBookHoldingsQuery(bookId, enabled);

  const value = useMemo(() => {
    if (!bookId) return EMPTY_PORTFOLIO_HOLDINGS;
    return {
      instruments: mergeLwwRows(
        query.value.instruments.filter((i) => i.book_id === bookId),
        storeInstruments.filter((i) => i.book_id === bookId),
      ),
      positions: mergeLwwRows(
        query.value.positions.filter((p) => p.book_id === bookId),
        storePositions.filter((p) => p.book_id === bookId),
      ),
      trades: mergeLwwRows(
        query.value.trades.filter((t) => t.book_id === bookId),
        storeTrades.filter((t) => t.book_id === bookId),
      ),
    };
  }, [query.value, storeInstruments, storePositions, storeTrades, bookId]);

  return { value, loading: query.loading, error: query.error };
}
