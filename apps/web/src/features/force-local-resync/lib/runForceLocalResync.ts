import { clearFinanceQueryPersist } from "@/shared/lib/queryPersist";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { SystemState } from "@/shared/model/finance/types";
import { runClientSync } from "@/shared/sync/runClientSync";
import {
  getForceResyncRemainingMs,
  recordForceResyncSuccess,
} from "./forceResyncCooldown";

export type ForceResyncFailReason = "offline" | "cooldown" | "sync_failed";

export type ForceResyncResult =
  | { ok: true }
  | {
      ok: false;
      reason: ForceResyncFailReason;
      remainingMs?: number;
      message?: string;
    };

export type RunForceLocalResyncOpts = {
  userId: string;
  now?: number;
  online?: boolean;
  /** Injected for tests */
  runSync?: typeof runClientSync;
  storage?: Pick<Storage, "getItem" | "setItem">;
};

function emptyFinanceState(): SystemState {
  const base = structuredClone(DEFAULT_STATE) as SystemState;
  return {
    ...base,
    last_sync_time: 0,
    sync_cursor: null,
    sync_domain_versions: {},
  };
}

/**
 * Clear current-user finance local cache then full pull (scope=all, pullSince=0).
 * Does not logout; does not clear force-resync cooldown key.
 */
export async function runForceLocalResync(
  opts: RunForceLocalResyncOpts,
): Promise<ForceResyncResult> {
  const {
    userId,
    now = Date.now(),
    online = typeof navigator !== "undefined" ? navigator.onLine : true,
    runSync = runClientSync,
    storage = localStorage,
  } = opts;

  if (!userId) {
    return { ok: false, reason: "sync_failed", message: "未登入" };
  }
  if (!online) {
    return {
      ok: false,
      reason: "offline",
      message: "需連線才能自遠端重新下載",
    };
  }

  const remainingMs = getForceResyncRemainingMs(userId, now, storage);
  if (remainingMs > 0) {
    return { ok: false, reason: "cooldown", remainingMs };
  }

  useFinanceStore.getState().importState(emptyFinanceState());
  clearFinanceQueryPersist(userId);

  try {
    // Pull-only: after wipe, pushSince would be 0 and echo the full dump → D1 batch 500
    await runSync({ scope: "all", userId, pullSince: 0, skipPush: true });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "同步失敗，請稍後再試（尚未進入冷卻）";
    return { ok: false, reason: "sync_failed", message };
  }

  // 096: balances come from fundingLocations pull; no incomplete full-ledger rebuild
  recordForceResyncSuccess(userId, now, storage);
  return { ok: true };
}
