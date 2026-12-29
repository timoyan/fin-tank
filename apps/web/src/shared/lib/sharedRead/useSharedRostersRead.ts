import { keepPreviousData, useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/shared/api/apiClient";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  memberCompositeId,
  mergeMemberRosterRows,
} from "@/shared/lib/memberRosterMerge";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import {
  EMPTY_LEDGER_MEMBERS,
  EMPTY_LEDGER_PARTICIPANTS,
  EMPTY_PORTFOLIO_MEMBERS,
  EMPTY_PORTFOLIO_PARTICIPANTS,
  ledgerMembersFromApi,
  ledgerParticipantsFromApi,
  portfolioMembersFromApi,
  portfolioParticipantsFromApi,
  type SharedQueryResult,
} from "@/shared/lib/sharedRead/mapSharedRows";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type {
  LedgerMember,
  LedgerParticipant,
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";

/** GET /api/ledgers/:ledgerId/members */
export function useSharedLedgerMembersQuery(
  ledgerId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.ledgers.members(ledgerId ?? ""),
    `ledgers/${ledgerId ?? ""}/members`,
    ledgerMembersFromApi,
    "無法載入帳本成員",
    EMPTY_LEDGER_MEMBERS,
    enabled && ledgerId != null,
  );
}

/** GET /api/ledgers/:ledgerId/participants */
export function useSharedLedgerParticipantsQuery(
  ledgerId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.ledgers.participants(ledgerId ?? ""),
    `ledgers/${ledgerId ?? ""}/participants`,
    ledgerParticipantsFromApi,
    "無法載入帳本訪客",
    EMPTY_LEDGER_PARTICIPANTS,
    enabled && ledgerId != null,
  );
}

/** GET /api/portfolio-books/:bookId/members */
export function useSharedPortfolioMembersQuery(
  bookId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.portfolio.members(bookId ?? ""),
    `portfolio-books/${bookId ?? ""}/members`,
    portfolioMembersFromApi,
    "無法載入投資簿成員",
    EMPTY_PORTFOLIO_MEMBERS,
    enabled && bookId != null,
  );
}

/** GET /api/portfolio-books/:bookId/participants */
export function useSharedPortfolioParticipantsQuery(
  bookId: string | null,
  enabled = true,
) {
  return usePersonalGetQuery(
    queryKeys.shared.portfolio.participants(bookId ?? ""),
    `portfolio-books/${bookId ?? ""}/participants`,
    portfolioParticipantsFromApi,
    "無法載入投資簿訪客",
    EMPTY_PORTFOLIO_PARTICIPANTS,
    enabled && bookId != null,
  );
}

export function useMergedLedgerMembers(
  store: readonly LedgerMember[],
  ledgerId: string | null,
  enabled = true,
): SharedQueryResult<LedgerMember[]> {
  const query = useSharedLedgerMembersQuery(ledgerId, enabled);
  const value = useMemo(() => {
    if (!ledgerId) return EMPTY_LEDGER_MEMBERS;
    const serverScoped = query.value.filter((m) => m.ledger_id === ledgerId);
    const scoped = store.filter((m) => m.ledger_id === ledgerId);
    return mergeMemberRosterRows(
      serverScoped,
      scoped,
      (m) => memberCompositeId(m.ledger_id, m.user_id),
      query.isSuccess,
    );
  }, [query.value, query.isSuccess, store, ledgerId]);
  return { value, loading: query.loading, error: query.error };
}

export function useMergedLedgerParticipants(
  store: readonly LedgerParticipant[],
  ledgerId: string | null,
  enabled = true,
): SharedQueryResult<LedgerParticipant[]> {
  const query = useSharedLedgerParticipantsQuery(ledgerId, enabled);
  const value = useMemo(() => {
    if (!ledgerId) return EMPTY_LEDGER_PARTICIPANTS;
    const serverScoped = query.value.filter((p) => p.ledger_id === ledgerId);
    const scoped = store.filter((p) => p.ledger_id === ledgerId);
    return mergeLwwRows(serverScoped, scoped);
  }, [query.value, store, ledgerId]);
  return { value, loading: query.loading, error: query.error };
}

export function useMergedPortfolioMembers(
  store: readonly PortfolioMember[],
  bookId: string | null,
  enabled = true,
): SharedQueryResult<PortfolioMember[]> {
  const query = useSharedPortfolioMembersQuery(bookId, enabled);
  const value = useMemo(() => {
    if (!bookId) return EMPTY_PORTFOLIO_MEMBERS;
    const serverScoped = query.value.filter((m) => m.book_id === bookId);
    const scoped = store.filter((m) => m.book_id === bookId);
    return mergeMemberRosterRows(
      serverScoped,
      scoped,
      (m) => memberCompositeId(m.book_id, m.user_id),
      query.isSuccess,
    );
  }, [query.value, query.isSuccess, store, bookId]);
  return { value, loading: query.loading, error: query.error };
}

export function useMergedPortfolioParticipants(
  store: readonly PortfolioParticipant[],
  bookId: string | null,
  enabled = true,
): SharedQueryResult<PortfolioParticipant[]> {
  const query = useSharedPortfolioParticipantsQuery(bookId, enabled);
  const value = useMemo(() => {
    if (!bookId) return EMPTY_PORTFOLIO_PARTICIPANTS;
    const serverScoped = query.value.filter((p) => p.book_id === bookId);
    const scoped = store.filter((p) => p.book_id === bookId);
    return mergeLwwRows(serverScoped, scoped);
  }, [query.value, store, bookId]);
  return { value, loading: query.loading, error: query.error };
}

/** Cap for multi-container member warm／strip (same spirit as expenses／capital). */
export const MAX_MEMBER_ROSTER_BATCH = 5;

/**
 * Batch ledger member queries for open strips／poll warm. Keys match
 * `useMergedLedgerMembers` so opening a panel reuses cache.
 */
export function useMergedLedgerMembersForLedgers(
  store: readonly LedgerMember[],
  ledgerIds: readonly string[],
  enabled = true,
): SharedQueryResult<LedgerMember[]> {
  const cappedIds = useMemo(() => {
    const out: string[] = [];
    for (const id of ledgerIds) {
      if (!id || out.includes(id)) continue;
      out.push(id);
      if (out.length >= MAX_MEMBER_ROSTER_BATCH) break;
    }
    return out;
  }, [ledgerIds]);

  const combined = useQueries({
    queries: cappedIds.map((ledgerId) => ({
      queryKey: queryKeys.shared.ledgers.members(ledgerId),
      queryFn: async () => api.get(`ledgers/${ledgerId}/members`).json(),
      enabled: enabled && ledgerId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      results,
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (cappedIds.length === 0) return EMPTY_LEDGER_MEMBERS;
    const merged: LedgerMember[] = [];
    for (let i = 0; i < cappedIds.length; i++) {
      const ledgerId = cappedIds[i];
      const q = combined.results[i];
      const serverScoped = ledgerMembersFromApi(q?.data).filter(
        (m) => m.ledger_id === ledgerId,
      );
      const scopedStore = store.filter((m) => m.ledger_id === ledgerId);
      merged.push(
        ...mergeMemberRosterRows(
          serverScoped,
          scopedStore,
          (m) => memberCompositeId(m.ledger_id, m.user_id),
          Boolean(q?.isSuccess),
        ),
      );
    }
    return merged;
  }, [combined.results, store, cappedIds]);

  return {
    value,
    loading: enabled && cappedIds.length > 0 && combined.isLoading,
    error: combined.isError ? "無法載入帳本成員" : null,
  };
}

export function useMergedPortfolioMembersForBooks(
  store: readonly PortfolioMember[],
  bookIds: readonly string[],
  enabled = true,
): SharedQueryResult<PortfolioMember[]> {
  const cappedIds = useMemo(() => {
    const out: string[] = [];
    for (const id of bookIds) {
      if (!id || out.includes(id)) continue;
      out.push(id);
      if (out.length >= MAX_MEMBER_ROSTER_BATCH) break;
    }
    return out;
  }, [bookIds]);

  const combined = useQueries({
    queries: cappedIds.map((bookId) => ({
      queryKey: queryKeys.shared.portfolio.members(bookId),
      queryFn: async () => api.get(`portfolio-books/${bookId}/members`).json(),
      enabled: enabled && bookId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      results,
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (cappedIds.length === 0) return EMPTY_PORTFOLIO_MEMBERS;
    const merged: PortfolioMember[] = [];
    for (let i = 0; i < cappedIds.length; i++) {
      const bookId = cappedIds[i];
      const q = combined.results[i];
      const serverScoped = portfolioMembersFromApi(q?.data).filter(
        (m) => m.book_id === bookId,
      );
      const scopedStore = store.filter((m) => m.book_id === bookId);
      merged.push(
        ...mergeMemberRosterRows(
          serverScoped,
          scopedStore,
          (m) => memberCompositeId(m.book_id, m.user_id),
          Boolean(q?.isSuccess),
        ),
      );
    }
    return merged;
  }, [combined.results, store, cappedIds]);

  return {
    value,
    loading: enabled && cappedIds.length > 0 && combined.isLoading,
    error: combined.isError ? "無法載入投資簿成員" : null,
  };
}

/** Batch ledger participant queries (keys match `useMergedLedgerParticipants`). */
export function useMergedLedgerParticipantsForLedgers(
  store: readonly LedgerParticipant[],
  ledgerIds: readonly string[],
  enabled = true,
): SharedQueryResult<LedgerParticipant[]> {
  const cappedIds = useMemo(() => {
    const out: string[] = [];
    for (const id of ledgerIds) {
      if (!id || out.includes(id)) continue;
      out.push(id);
      if (out.length >= MAX_MEMBER_ROSTER_BATCH) break;
    }
    return out;
  }, [ledgerIds]);

  const combined = useQueries({
    queries: cappedIds.map((ledgerId) => ({
      queryKey: queryKeys.shared.ledgers.participants(ledgerId),
      queryFn: async () => api.get(`ledgers/${ledgerId}/participants`).json(),
      enabled: enabled && ledgerId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      results,
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (cappedIds.length === 0) return EMPTY_LEDGER_PARTICIPANTS;
    const merged: LedgerParticipant[] = [];
    for (let i = 0; i < cappedIds.length; i++) {
      const ledgerId = cappedIds[i];
      const q = combined.results[i];
      const serverScoped = ledgerParticipantsFromApi(q?.data).filter(
        (p) => p.ledger_id === ledgerId,
      );
      const scopedStore = store.filter((p) => p.ledger_id === ledgerId);
      merged.push(...mergeLwwRows(serverScoped, scopedStore));
    }
    return merged;
  }, [combined.results, store, cappedIds]);

  return {
    value,
    loading: enabled && cappedIds.length > 0 && combined.isLoading,
    error: combined.isError ? "無法載入帳本訪客" : null,
  };
}

/** Batch portfolio participant queries (keys match `useMergedPortfolioParticipants`). */
export function useMergedPortfolioParticipantsForBooks(
  store: readonly PortfolioParticipant[],
  bookIds: readonly string[],
  enabled = true,
): SharedQueryResult<PortfolioParticipant[]> {
  const cappedIds = useMemo(() => {
    const out: string[] = [];
    for (const id of bookIds) {
      if (!id || out.includes(id)) continue;
      out.push(id);
      if (out.length >= MAX_MEMBER_ROSTER_BATCH) break;
    }
    return out;
  }, [bookIds]);

  const combined = useQueries({
    queries: cappedIds.map((bookId) => ({
      queryKey: queryKeys.shared.portfolio.participants(bookId),
      queryFn: async () =>
        api.get(`portfolio-books/${bookId}/participants`).json(),
      enabled: enabled && bookId.length > 0,
      placeholderData: keepPreviousData,
    })),
    combine: (results) => ({
      results,
      isLoading: results.some((q) => q.isLoading),
      isError: results.some((q) => q.isError),
    }),
  });

  const value = useMemo(() => {
    if (cappedIds.length === 0) return EMPTY_PORTFOLIO_PARTICIPANTS;
    const merged: PortfolioParticipant[] = [];
    for (let i = 0; i < cappedIds.length; i++) {
      const bookId = cappedIds[i];
      const q = combined.results[i];
      const serverScoped = portfolioParticipantsFromApi(q?.data).filter(
        (p) => p.book_id === bookId,
      );
      const scopedStore = store.filter((p) => p.book_id === bookId);
      merged.push(...mergeLwwRows(serverScoped, scopedStore));
    }
    return merged;
  }, [combined.results, store, cappedIds]);

  return {
    value,
    loading: enabled && cappedIds.length > 0 && combined.isLoading,
    error: combined.isError ? "無法載入投資簿訪客" : null,
  };
}
