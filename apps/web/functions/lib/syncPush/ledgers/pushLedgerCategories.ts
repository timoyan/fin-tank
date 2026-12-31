import { asRole, decideLedgerCategoryWrite } from "#fn/syncHelpers";
import {
  ensureCallerMembership,
  resolveLedgerOwner,
} from "#fn/syncPush/ledgers/helpers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

/** Ledger categories: membership + owner only; stored under ledger owner */
export async function pushLedgerCategories(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  rows: ChangeRow[],
): Promise<void> {
  for (const c of rows) {
    const catId = String(c.id || "");
    const ledgerId = String(c.ledger_id || "");
    if (!catId || !ledgerId) {
      if (catId) {
        ctx.rejected.push({
          entity: "ledgerCategories",
          id: catId,
          reason: "ledger_id required",
        });
      }
      continue;
    }

    const ledger = await resolveLedgerOwner(ctx, ledgerOwnerCache, ledgerId);
    if (!ledger || ledger.is_deleted === 1) {
      ctx.rejected.push({
        entity: "ledgerCategories",
        id: catId,
        reason: "ledger not found",
      });
      continue;
    }

    const member = await ensureCallerMembership(
      ctx,
      ledgerId,
      ledger.user_id,
      Number(c.updated_at) || Date.now(),
      Date.now(),
    );
    if (!member) {
      ctx.rejected.push({
        entity: "ledgerCategories",
        id: catId,
        reason: "not a member",
      });
      continue;
    }
    const catDecision = decideLedgerCategoryWrite({
      role: asRole(member.role),
      ledger,
    });
    if (catDecision.action === "reject") {
      ctx.rejected.push({
        entity: "ledgerCategories",
        id: catId,
        reason: catDecision.reason,
      });
      continue;
    }

    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO ledger_categories
           (user_id, ledger_id, id, name, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, ledger_id, id) DO UPDATE SET
             name = excluded.name, updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > ledger_categories.updated_at`,
        )
        .bind(
          ledger.user_id,
          ledgerId,
          catId,
          c.name,
          c.updated_at,
          c.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
    ctx.dirtyLedgerIds.add(ledgerId);
  }
}
