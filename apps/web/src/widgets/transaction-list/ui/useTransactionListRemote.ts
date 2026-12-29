import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/shared/api/apiClient";
import { queryKeys } from "@/shared/api/queryKeys";
import { i18n } from "@/shared/i18n";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useApp } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { Transaction } from "@/shared/model/finance/types";
import { currentMonthFilterRange } from "./transactionListHelpers";
import {
  applyLocalWriteToRemoteList,
  type RemoteListItem,
  remoteItemToTx,
  sortListedTxs,
  txMatchesListFilters,
} from "./transactionListRemote";

/** Filters + GET /api/transactions infinite list + optimistic reconcile. */
export function useTransactionListRemote(storeTransactions: Transaction[]) {
  const { syncStatus } = useApp();
  const readsReady = usePersonalReadsEnabled();
  const queryClient = useQueryClient();

  const monthDefaults = currentMonthFilterRange();
  const [filterFrom, setFilterFrom] = useState(monthDefaults.from);
  const [filterTo, setFilterTo] = useState(monthDefaults.to);
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [remoteTxs, setRemoteTxs] = useState<Transaction[] | null>(null);
  const [remoteCategoryNames, setRemoteCategoryNames] = useState<
    Map<string, string>
  >(() => new Map());
  /** Categories seen in the last date-range fetch (no category filter). */
  const [rangeCategoryIds, setRangeCategoryIds] = useState(
    () => new Set<string>(),
  );
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const hasRemoteListRef = useRef(false);
  /** Local write waiting for syncing→synced before API reconcile. */
  const pendingListReconcileRef = useRef(false);
  const pendingTxIdsRef = useRef<string[]>([]);
  const sawSyncingForListRef = useRef(false);
  const filterFromRef = useRef(filterFrom);
  const filterToRef = useRef(filterTo);
  const filterCategoryIdRef = useRef(filterCategoryId);
  filterFromRef.current = filterFrom;
  filterToRef.current = filterTo;
  filterCategoryIdRef.current = filterCategoryId;

  const listFilters = useMemo(
    () => ({
      from: filterFrom || undefined,
      to: filterTo || undefined,
      categoryId: filterCategoryId || null,
    }),
    [filterFrom, filterTo, filterCategoryId],
  );

  const listQueryKey = queryKeys.personal.transactions.list(listFilters);

  const refreshListedTxs = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.personal.transactions.all,
    });
  }, [queryClient]);

  /**
   * Patch remoteTxs from the post-write store row, then wait for a real sync
   * cycle before GET /api/transactions (avoids stale D1 before push).
   */
  const scheduleListReconcile = useCallback(
    (txIds: string[]) => {
      // Cancel in-flight list GETs so a response started before this write
      // cannot wipe the optimistic row(s).
      void queryClient.cancelQueries({
        queryKey: queryKeys.personal.transactions.all,
      });
      const storeTxs = useFinanceStore.getState().transactions || [];
      const from = filterFromRef.current;
      const to = filterToRef.current;
      const categoryId = filterCategoryIdRef.current;
      const categoryIdsToAdd: string[] = [];
      setRemoteTxs((prev) => {
        let next = prev;
        for (const id of txIds) {
          const tx = storeTxs.find((t) => t.id === id);
          if (!tx) continue;
          next = applyLocalWriteToRemoteList(next, tx, from, to, categoryId);
          if (tx.category_id && tx.is_deleted !== 1 && !categoryId) {
            categoryIdsToAdd.push(tx.category_id);
          }
        }
        return next;
      });
      if (categoryIdsToAdd.length > 0) {
        setRangeCategoryIds((ids) => {
          let changed = false;
          const copy = new Set(ids);
          for (const cid of categoryIdsToAdd) {
            if (!copy.has(cid)) {
              copy.add(cid);
              changed = true;
            }
          }
          return changed ? copy : ids;
        });
      }
      hasRemoteListRef.current = true;
      setRemoteError(null);
      pendingListReconcileRef.current = true;
      pendingTxIdsRef.current = [
        ...new Set([...pendingTxIdsRef.current, ...txIds]),
      ];
      // If already mid-sync, keep sawSyncing so we refresh on the next synced.
      if (syncStatus === "syncing") {
        sawSyncingForListRef.current = true;
      }
    },
    [queryClient, syncStatus],
  );

  // Reconcile with API only after a write-triggered sync finishes (not while
  // status is still "synced" before debounce fires). Sync onSuccess also
  // invalidates personal queries; this bump covers write-pending edge cases.
  useEffect(() => {
    if (syncStatus === "syncing" && pendingListReconcileRef.current) {
      sawSyncingForListRef.current = true;
      return;
    }
    if (
      syncStatus === "synced" &&
      pendingListReconcileRef.current &&
      sawSyncingForListRef.current
    ) {
      pendingListReconcileRef.current = false;
      sawSyncingForListRef.current = false;
      refreshListedTxs();
    }
  }, [syncStatus, refreshListedTxs]);

  const listQuery = useInfiniteQuery({
    queryKey: listQueryKey,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams();
      if (filterFrom) params.set("from", filterFrom);
      if (filterTo) params.set("to", filterTo);
      if (filterCategoryId) params.set("category_id", filterCategoryId);
      params.set("limit", "100");
      if (pageParam) params.set("cursor", pageParam);
      return api.get(`transactions?${params}`).json<{
        items: RemoteListItem[];
        next_cursor?: string;
        total?: number;
      }>();
    },
    initialPageParam: "" as string,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: readsReady,
    placeholderData: keepPreviousData,
  });

  const listTotal = useMemo(() => {
    const pages = listQuery.data?.pages;
    if (!pages?.length) return null;
    for (const p of pages) {
      if (typeof p.total === "number" && Number.isFinite(p.total)) {
        return Math.max(0, Math.floor(p.total));
      }
    }
    return null;
  }, [listQuery.data]);

  const fetchMoreListedTxs = useCallback(() => {
    if (listQuery.hasNextPage && !listQuery.isFetchingNextPage) {
      void listQuery.fetchNextPage();
    }
  }, [
    listQuery.hasNextPage,
    listQuery.isFetchingNextPage,
    listQuery.fetchNextPage,
  ]);

  // Delayed loading: cold immediate; refetch after 400ms while fetching.
  useEffect(() => {
    if (!listQuery.isFetching || listQuery.isFetchingNextPage) {
      setRemoteLoading(false);
      return;
    }
    if (!hasRemoteListRef.current) {
      setRemoteLoading(true);
      return;
    }
    const timer = setTimeout(() => setRemoteLoading(true), 400);
    return () => clearTimeout(timer);
  }, [listQuery.isFetching, listQuery.isFetchingNextPage]);

  // Map query result into remoteTxs; LWW-overlay store rows so a stale GET
  // (or cash txs never merged via slim pull) cannot wipe a newer local edit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: dataUpdatedAt for same-key invalidate
  useEffect(() => {
    if (listQuery.data === undefined) return;
    const pages = Array.isArray(listQuery.data.pages)
      ? listQuery.data.pages
      : [];
    const items = pages.flatMap((p) =>
      Array.isArray(p?.items) ? p.items : [],
    );
    const names = new Map<string, string>();
    for (const row of items) {
      if (row.category_id && row.category_name) {
        names.set(row.category_id, row.category_name);
      }
    }

    setRemoteCategoryNames(names);
    let next = items.map(remoteItemToTx);
    const storeTxs = useFinanceStore.getState().transactions || [];
    const remoteById = new Map(next.map((t) => [t.id, t]));
    const pendingIds = new Set(pendingTxIdsRef.current);
    for (const tx of storeTxs) {
      const remote = remoteById.get(tx.id);
      if (
        remote &&
        remote.updated_at > tx.updated_at &&
        !pendingIds.has(tx.id)
      ) {
        continue;
      }
      if (!remote && tx.is_deleted === 1) continue;
      if (
        !remote &&
        !txMatchesListFilters(tx, filterFrom, filterTo, filterCategoryId)
      ) {
        continue;
      }
      next = applyLocalWriteToRemoteList(
        next,
        tx,
        filterFrom,
        filterTo,
        filterCategoryId,
      );
    }
    if (!pendingListReconcileRef.current) {
      pendingTxIdsRef.current = [];
    }
    setRemoteTxs(next);
    hasRemoteListRef.current = true;
    if (!filterCategoryId) {
      const ids = new Set<string>();
      for (const row of next) {
        if (row.category_id) ids.add(row.category_id);
      }
      setRangeCategoryIds(ids);
    }
    setRemoteLoading(false);
    setRemoteError(null);
  }, [
    listQuery.data,
    // Same-key invalidate refetch may keep a stable data ref.
    listQuery.dataUpdatedAt,
    filterFrom,
    filterTo,
    filterCategoryId,
    storeTransactions,
  ]);

  useEffect(() => {
    if (!listQuery.isError) return;
    if (!hasRemoteListRef.current) {
      setRemoteTxs(null);
      setRemoteCategoryNames(new Map());
      if (!filterCategoryId) setRangeCategoryIds(new Set());
    }
    setRemoteLoading(false);
    setRemoteError(
      i18n.t("list.remoteError", {
        ns: "ledger",
        defaultValue: "無法載入篩選結果",
      }),
    );
  }, [listQuery.isError, filterCategoryId]);

  const listedTxs = useMemo(() => sortListedTxs(remoteTxs || []), [remoteTxs]);

  /**
   * Category filter options: subjects appearing in the current date-range list.
   * When a category is already selected, keep the broader date-range set so the
   * user can switch categories without clearing first.
   */
  const listedCategoryIds = useMemo(() => {
    if (!filterCategoryId) {
      const ids = new Set<string>();
      for (const t of listedTxs) {
        if (t.category_id) ids.add(t.category_id);
      }
      return ids;
    }
    return rangeCategoryIds;
  }, [filterCategoryId, listedTxs, rangeCategoryIds]);

  const clearFilters = () => {
    const next = currentMonthFilterRange();
    setFilterFrom(next.from);
    setFilterTo(next.to);
    setFilterCategoryId("");
    setRangeCategoryIds(new Set());
  };

  return {
    filterFrom,
    filterTo,
    filterCategoryId,
    setFilterFrom,
    setFilterTo,
    setFilterCategoryId,
    clearFilters,
    listedTxs,
    listedCategoryIds,
    listTotal,
    listHasMore: Boolean(listQuery.hasNextPage),
    listFetchingMore: listQuery.isFetchingNextPage,
    fetchMoreListedTxs,
    remoteLoading,
    remoteError,
    hasRemoteList: remoteTxs != null,
    remoteTxs,
    remoteCategoryNames,
    scheduleListReconcile,
  };
}
