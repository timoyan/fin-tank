import type { ServerSyncData } from "@/shared/model/finance/financeActions/types";
import type { useFinanceStore } from "@/shared/model/finance/store";
import type { SyncInvalidateDomain } from "@/shared/sync/syncInvalidate";
import type { SyncScope } from "@/shared/sync/syncScope";

export type FinanceStoreState = ReturnType<typeof useFinanceStore.getState>;

export interface SyncPullResponse {
  data?: ServerSyncData;
  invalidate?: unknown;
  versions?: unknown;
  timestamp?: number;
  has_more?: boolean;
  next_cursor?: string | null;
}

export interface SyncPushResponse {
  success?: boolean;
  server_timestamp?: number;
  funding_locations_balances?: Array<{
    id: string;
    balance: number;
    updated_at: number;
  }>;
  rejected?: Array<{ reason?: string }>;
}

export type RunClientSyncOptions = {
  scope?: SyncScope;
  userId: string;
  /**
   * Override GET `since` (e.g. `0` to heal missed ledger/portfolio rows).
   * Push still filters against store `last_sync_time` at sync start (unless skipPush).
   */
  pullSince?: number;
  /** Pull only — used by force local resync after clearing cache (avoid echo-push of full dump). */
  skipPush?: boolean;
  /**
   * 112: skip GET pull (push-only). Used when WS healthy on write path.
   * Ignored when `pullSince` is set (heal must pull).
   */
  skipPull?: boolean;
};

export type RunClientSyncResult = {
  serverTime: number;
  /**
   * Domains from pull `invalidate` when the field was present (may be `[]`
   * for a quiet P4 pull). `undefined` means a legacy response without the
   * field — settle should fall back to scope-root invalidate.
   */
  invalidate: SyncInvalidateDomain[] | undefined;
};
