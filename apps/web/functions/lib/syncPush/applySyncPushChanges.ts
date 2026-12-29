import { filterValidChangeRows } from "#fn/schemas/syncChangeRow";
import { clampChangeUpdatedAt } from "#fn/syncPush/clampUpdatedAt";
import { applyLedgerSyncPush } from "#fn/syncPush/ledgers";
import {
  applyPersonalCoreSyncPush,
  applyPersonalExtendedSyncPush,
} from "#fn/syncPush/personal";
import { applyPortfolioSyncPush } from "#fn/syncPush/portfolio";
import type {
  SyncPushApplyResult,
  SyncPushContext,
  SyncPushRejected,
} from "#fn/syncPush/types";

export type {
  ChangeRow,
  OwnerSnap,
  SyncPushApplyResult,
  SyncPushContext,
  SyncPushRejected,
} from "#fn/syncPush/types";

/**
 * Apply scoped client `changes.*` rows: validate rows, build LWW statements,
 * collect rejected / dirty ledger ids. Caller runs `db.batch(statements)`.
 */
export async function applySyncPushChanges(
  db: D1Database,
  userId: string,
  changes: Record<string, unknown>,
): Promise<SyncPushApplyResult> {
  // Fill missing or non-numeric stamps before validation, or those rows are dropped
  // and never reach last-write-wins.
  clampChangeUpdatedAt(changes);

  let skippedRows = 0;
  for (const key of Object.keys(changes)) {
    const val = changes[key];
    if (!Array.isArray(val)) continue;
    const filtered = filterValidChangeRows(val);
    changes[key] = filtered.kept;
    skippedRows += filtered.skipped;
  }

  const rejected: SyncPushRejected[] = [];
  const ctx: SyncPushContext = {
    db,
    userId,
    statements: [],
    processedCount: 0,
    dirtyLedgerIds: new Set<string>(),
    dirtyBookIds: new Set<string>(),
    rejected,
  };

  // Preserve original entity processing order (personal core → ledger → personal extended → portfolio).
  applyPersonalCoreSyncPush(ctx, changes);
  await applyLedgerSyncPush(ctx, changes);
  applyPersonalExtendedSyncPush(ctx, changes);
  await applyPortfolioSyncPush(ctx, changes);

  return {
    statements: ctx.statements,
    processedCount: ctx.processedCount,
    dirtyLedgerIds: ctx.dirtyLedgerIds,
    dirtyBookIds: ctx.dirtyBookIds,
    rejected: ctx.rejected,
    skippedRows,
  };
}
