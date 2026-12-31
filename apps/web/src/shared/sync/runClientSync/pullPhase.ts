import { api } from "@/shared/api/apiClient";
import type { ServerSyncData } from "@/shared/model/finance/financeActions/types";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  FinanceStoreState,
  SyncPullResponse,
} from "@/shared/sync/runClientSync/types";
import {
  parseSyncDomainVersions,
  parseSyncInvalidateList,
  type SyncInvalidateDomain,
} from "@/shared/sync/syncInvalidate";
import type { SyncScope } from "@/shared/sync/syncScope";

function buildVersionsParam(storedVersions: Record<string, number>): string {
  if (Object.keys(storedVersions).length === 0) return "";
  const versionsJson = JSON.stringify(storedVersions);
  // Cap oversized watermark payload (ignore → legacy vs since).
  return versionsJson.length <= 2048
    ? `&versions=${encodeURIComponent(versionsJson)}`
    : "";
}

function isPullPagePresent(
  pullData: SyncPullResponse | null | undefined,
): boolean {
  return (
    pullData != null &&
    (Object.hasOwn(pullData, "data") ||
      Object.hasOwn(pullData, "invalidate") ||
      Object.hasOwn(pullData, "timestamp"))
  );
}

function mergePullDomainVersions(rawVersions: unknown): void {
  const incoming = parseSyncDomainVersions(rawVersions);
  if (Object.keys(incoming).length === 0) return;
  const prev = useFinanceStore.getState().sync_domain_versions ?? {};
  useFinanceStore.setState({
    sync_domain_versions: { ...prev, ...incoming },
  });
}

function collectPullInvalidate(
  pullData: SyncPullResponse,
  invalidateAcc: Set<SyncInvalidateDomain>,
): boolean {
  if (!Object.hasOwn(pullData, "invalidate")) return false;
  for (const d of parseSyncInvalidateList(pullData.invalidate)) {
    invalidateAcc.add(d);
  }
  return true;
}

function applyPullPage(
  storeState: FinanceStoreState,
  pullData: SyncPullResponse,
  options: {
    hasMore: boolean;
    nextCursor: string | null;
    advanceWatermark: boolean;
  },
): number {
  // 113: `data` may be {} or omitted; still honor invalidate／pagination.
  const pageData: ServerSyncData =
    pullData?.data && typeof pullData.data === "object"
      ? { ...pullData.data }
      : {};
  pageData.next_cursor = options.nextCursor;

  if (Object.hasOwn(pullData, "versions")) {
    mergePullDomainVersions(pullData.versions);
  }

  const pageTimestamp = pullData.timestamp ?? 0;
  storeState.mergeServerData(pageData, pageTimestamp, {
    updateSyncTime: options.advanceWatermark && !options.hasMore,
    updateCursor: options.advanceWatermark,
  });

  return options.advanceWatermark && !options.hasMore ? pageTimestamp : 0;
}

export interface PullPhaseParams {
  storeState: FinanceStoreState;
  scope: SyncScope;
  pullSince: number;
  advanceWatermark: boolean;
  initialServerTime: number;
}

export interface PullPhaseResult {
  serverTime: number;
  invalidateAcc: Set<SyncInvalidateDomain>;
  sawInvalidateField: boolean;
}

export async function runPullPhase({
  storeState,
  scope,
  pullSince,
  advanceWatermark,
  initialServerTime,
}: PullPhaseParams): Promise<PullPhaseResult> {
  let newServerTime = initialServerTime;
  const invalidateAcc = new Set<SyncInvalidateDomain>();
  let sawInvalidateField = false;

  try {
    let hasMore = true;
    // Cursor table index is scope-relative. Never resume a personal/all cursor
    // on ledgers-only (skips portfolioCapitalEvents). In-loop pages still chain.
    let nextCursor =
      scope === "ledgers" ? null : (storeState.sync_cursor ?? null);
    const versionsParam = buildVersionsParam(
      storeState.sync_domain_versions ?? {},
    );

    // 060 keyset pagination: next_cursor is opaque continuation token (pass-through only)
    while (hasMore) {
      const cursorParam = nextCursor
        ? `&cursor=${encodeURIComponent(nextCursor)}`
        : "";
      const pullData = await api
        .get(
          `sync?since=${pullSince}&scope=${scope}${cursorParam}${versionsParam}`,
        )
        .json<SyncPullResponse>();

      if (!isPullPagePresent(pullData)) {
        hasMore = false;
        break;
      }

      hasMore = !!pullData.has_more;
      nextCursor = pullData.next_cursor || null;

      if (collectPullInvalidate(pullData, invalidateAcc)) {
        sawInvalidateField = true;
      }

      const advancedTs = applyPullPage(storeState, pullData, {
        hasMore,
        nextCursor,
        advanceWatermark,
      });
      if (advancedTs > newServerTime) {
        newServerTime = advancedTs;
      }
    }
  } catch (e) {
    console.warn("Pull sync failed:", e);
    throw e;
  }

  return { serverTime: newServerTime, invalidateAcc, sawInvalidateField };
}
