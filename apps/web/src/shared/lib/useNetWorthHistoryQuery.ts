import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HTTPError } from "ky";
import { useCallback, useState } from "react";
import { api } from "@/shared/api/apiClient";
import { readHttpErrorJson } from "@/shared/api/apiErr";
import { queryKeys } from "@/shared/api/queryKeys";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import type {
  NetWorthSnapshotInput,
  NetWorthSnapshotRecord,
} from "@/shared/model/finance/netWorthHistory";

export interface NetWorthHistoryResponse {
  current_month: string;
  snapshots: NetWorthSnapshotRecord[];
}

export interface RefreshSnapshotResponse {
  current_month: string;
  snapshot: NetWorthSnapshotRecord;
}

export interface UpsertSnapshotResponse {
  snapshot: NetWorthSnapshotRecord;
}

async function readErrorMessage(
  err: unknown,
  fallback: string,
): Promise<string> {
  if (err instanceof HTTPError) {
    const body = await readHttpErrorJson<{ error?: unknown }>(err);
    if (typeof body?.error === "string" && body.error.trim()) {
      return body.error;
    }
  }
  return fallback;
}

function mergeSnapshotIntoCache(
  prev: NetWorthHistoryResponse | undefined,
  snapshot: NetWorthSnapshotRecord,
  currentMonth?: string,
): NetWorthHistoryResponse {
  const existing = prev?.snapshots ?? [];
  const next = existing.some((s) => s.year_month === snapshot.year_month)
    ? existing.map((s) => (s.year_month === snapshot.year_month ? snapshot : s))
    : [...existing, snapshot].sort((a, b) =>
        a.year_month.localeCompare(b.year_month),
      );
  return {
    current_month: currentMonth ?? prev?.current_month ?? "",
    snapshots: next,
  };
}

export function useNetWorthHistoryQuery(active: boolean) {
  const readsReady = usePersonalReadsEnabled();
  const enabled = readsReady && active;
  const queryClient = useQueryClient();
  const [mutationError, setMutationError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: queryKeys.personal.stats.netWorthHistory,
    enabled,
    queryFn: async ({ signal }) => {
      return api
        .get("stats/net-worth-history", { signal })
        .json<NetWorthHistoryResponse>();
    },
    staleTime: 60_000,
  });

  const refreshMutation = useMutation({
    mutationFn: async () =>
      api.post("stats/net-worth-history").json<RefreshSnapshotResponse>(),
    onMutate: () => setMutationError(null),
    onSuccess: (data) => {
      queryClient.setQueryData<NetWorthHistoryResponse>(
        queryKeys.personal.stats.netWorthHistory,
        (prev) =>
          mergeSnapshotIntoCache(prev, data.snapshot, data.current_month),
      );
    },
    onError: async (err) => {
      setMutationError(await readErrorMessage(err, "更新本月快照失敗"));
    },
  });

  const upsertMutation = useMutation({
    mutationFn: async (vars: { month: string; input: NetWorthSnapshotInput }) =>
      api
        .put(`stats/net-worth-history/${encodeURIComponent(vars.month)}`, {
          json: vars.input,
        })
        .json<UpsertSnapshotResponse>(),
    onMutate: () => setMutationError(null),
    onSuccess: (data) => {
      queryClient.setQueryData<NetWorthHistoryResponse>(
        queryKeys.personal.stats.netWorthHistory,
        (prev) => mergeSnapshotIntoCache(prev, data.snapshot),
      );
    },
    onError: async (err) => {
      setMutationError(await readErrorMessage(err, "儲存快照失敗"));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (month: string) =>
      api
        .delete(`stats/net-worth-history/${encodeURIComponent(month)}`)
        .json<{ ok: boolean }>(),
    onMutate: () => setMutationError(null),
    onSuccess: (_data, month) => {
      queryClient.setQueryData<NetWorthHistoryResponse>(
        queryKeys.personal.stats.netWorthHistory,
        (prev) =>
          prev
            ? {
                ...prev,
                snapshots: prev.snapshots.filter((s) => s.year_month !== month),
              }
            : prev,
      );
    },
    onError: async (err) => {
      setMutationError(await readErrorMessage(err, "刪除快照失敗"));
    },
  });

  const refreshCurrentMonth = useCallback(async () => {
    return refreshMutation.mutateAsync();
  }, [refreshMutation]);

  const upsertSnapshot = useCallback(
    async (month: string, input: NetWorthSnapshotInput) => {
      return upsertMutation.mutateAsync({ month, input });
    },
    [upsertMutation],
  );

  const deleteSnapshot = useCallback(
    async (month: string) => {
      return deleteMutation.mutateAsync(month);
    },
    [deleteMutation],
  );

  const clearError = useCallback(() => setMutationError(null), []);

  const queryError = query.error ? "載入淨資產歷史失敗，請稍後再試" : null;

  return {
    snapshots: query.data?.snapshots ?? [],
    currentMonth: query.data?.current_month ?? "",
    loading: query.isLoading || query.isFetching,
    error: mutationError ?? queryError,
    mutating:
      refreshMutation.isPending ||
      upsertMutation.isPending ||
      deleteMutation.isPending,
    refreshCurrentMonth,
    upsertSnapshot,
    deleteSnapshot,
    clearError,
  };
}
