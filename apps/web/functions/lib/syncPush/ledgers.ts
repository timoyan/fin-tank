import { pushLedgerCategories } from "#fn/syncPush/ledgers/pushLedgerCategories";
import { pushLedgerExpenses } from "#fn/syncPush/ledgers/pushLedgerExpenses";
import { pushLedgers } from "#fn/syncPush/ledgers/pushLedgers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

export async function applyLedgerSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): Promise<void> {
  /** In-request cache: ledger_id → owner snapshot */
  const ledgerOwnerCache = new Map<string, OwnerSnap>();

  if (Array.isArray(changes.ledgers)) {
    await pushLedgers(ctx, ledgerOwnerCache, changes.ledgers as ChangeRow[]);
  }
  if (Array.isArray(changes.ledgerCategories)) {
    await pushLedgerCategories(
      ctx,
      ledgerOwnerCache,
      changes.ledgerCategories as ChangeRow[],
    );
  }
  if (Array.isArray(changes.ledgerExpenses)) {
    await pushLedgerExpenses(
      ctx,
      ledgerOwnerCache,
      changes.ledgerExpenses as ChangeRow[],
    );
  }
}
