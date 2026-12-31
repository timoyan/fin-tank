import { api } from "@/shared/api/apiClient";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { LocalSyncChanges } from "@/shared/sync/runClientSync/collectChanges";
import type { SyncPushResponse } from "@/shared/sync/runClientSync/types";
import {
  domainsFromOutboundChanges,
  type SyncInvalidateDomain,
} from "@/shared/sync/syncInvalidate";
import type { SyncScope } from "@/shared/sync/syncScope";
import { filterOutboundChanges } from "@/shared/sync/validateOutboundChanges";

function applyServerBalanceSnapshot(
  snap: SyncPushResponse["funding_locations_balances"],
): void {
  if (!Array.isArray(snap) || snap.length === 0) return;
  const byId = new Map(snap.map((r) => [r.id, r]));
  const locs = useFinanceStore.getState().fundingLocations || [];
  useFinanceStore.setState({
    fundingLocations: locs.map((f) => {
      const row = byId.get(f.id);
      if (!row) return f;
      return {
        ...f,
        balance: row.balance,
        // Server ledger snap is authoritative after reconcile.
        updated_at: row.updated_at,
      };
    }),
  });
}

function warnSharingPausedRejects(
  rejected: SyncPushResponse["rejected"],
): void {
  if (!Array.isArray(rejected)) return;
  const pausedRejects = rejected.filter((r) => r.reason === "sharing paused");
  if (pausedRejects.length > 0) {
    console.warn("sync rejected: sharing paused", pausedRejects);
    window.alert("帳本已暫停共編，僅擁有者可修改。");
  }
}

export interface PushPhaseParams {
  scope: SyncScope;
  localChanges: LocalSyncChanges;
  advanceWatermark: boolean;
  currentServerTime: number;
  sawInvalidateField: boolean;
  skipPull: boolean;
  invalidateAcc: Set<SyncInvalidateDomain>;
}

export interface PushPhaseResult {
  pushSucceeded: boolean;
  serverTime: number;
}

export async function runPushPhase({
  scope,
  localChanges,
  advanceWatermark,
  currentServerTime,
  sawInvalidateField,
  skipPull,
  invalidateAcc,
}: PushPhaseParams): Promise<PushPhaseResult> {
  const outbound = filterOutboundChanges(
    localChanges as unknown as Record<string, unknown>,
  );
  if (outbound.skipped > 0) {
    console.warn("sync outbound skipped invalid rows", outbound.skipped);
  }
  const pushRes = await api
    .post(`sync?scope=${scope}`, {
      json: {
        client_timestamp: Date.now(),
        changes: outbound.changes,
      },
    })
    .json<SyncPushResponse>();

  if (!pushRes?.success) {
    return { pushSucceeded: false, serverTime: currentServerTime };
  }

  let nextServerTime = currentServerTime;
  if (advanceWatermark) {
    nextServerTime = Math.max(nextServerTime, pushRes.server_timestamp ?? 0);
    useFinanceStore.setState({ last_sync_time: nextServerTime });
  }
  // Pull invalidate was computed before this push; union domains implied by
  // outbound so stats／funding／transactions refetch (net-worth, list, …).
  // 112 skipPull: no pull field — still emit outbound domains for settle.
  if (sawInvalidateField || skipPull) {
    for (const d of domainsFromOutboundChanges(
      localChanges as unknown as Record<string, readonly unknown[]>,
    )) {
      invalidateAcc.add(d);
    }
  }
  applyServerBalanceSnapshot(pushRes.funding_locations_balances);
  warnSharingPausedRejects(pushRes.rejected);

  return { pushSucceeded: true, serverTime: nextServerTime };
}
