import { queryKeys } from "@/shared/api/queryKeys";
import { type NetWorthParts, netWorthFromApi } from "@/shared/lib/netWorthApi";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type { SyncStatusLite } from "@/shared/lib/useSyncReconcileEpoch";

const EMPTY_NET_WORTH: NetWorthParts = {
  tanks: 0,
  portfolio: 0,
  sharedBooks: 0,
  total: 0,
};

/** GET /api/stats/net-worth. Shared by Dashboard + TankSummary. */
export function useNetWorthQuery(
  sourceIdentity: unknown,
  syncStatus: SyncStatusLite,
) {
  void sourceIdentity;
  void syncStatus;
  const enabled = usePersonalReadsEnabled();
  const result = usePersonalGetQuery(
    queryKeys.personal.stats.netWorth,
    "stats/net-worth",
    netWorthFromApi,
    "無法載入淨資產",
    EMPTY_NET_WORTH,
    enabled,
  );
  return {
    ...result,
    loading: !enabled || result.loading,
  };
}
