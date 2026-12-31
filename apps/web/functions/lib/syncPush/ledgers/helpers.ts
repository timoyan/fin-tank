import { ensureOwnerMember, findLedgerById, getMembership } from "#fn/ledgers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

export async function resolveLedgerOwner(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  ledgerId: string,
): Promise<OwnerSnap | null> {
  const cached = ledgerOwnerCache.get(ledgerId);
  if (cached) return cached;
  const row = await findLedgerById(ctx.db, ledgerId);
  if (!row) return null;
  const snap: OwnerSnap = {
    user_id: row.user_id,
    is_deleted: row.is_deleted,
    sharing_paused: row.sharing_paused === 1 ? 1 : 0,
    status: row.status || "open",
  };
  ledgerOwnerCache.set(ledgerId, snap);
  return snap;
}

export async function ensureCallerMembership(
  ctx: SyncPushContext,
  ledgerId: string,
  ownerUserId: string,
  updatedAt: number,
  fallbackUpdatedAt: number,
) {
  let member = await getMembership(ctx.db, ledgerId, ctx.userId);
  if (!member && ownerUserId === ctx.userId) {
    ctx.statements.push(
      await ensureOwnerMember(ctx.db, ledgerId, ctx.userId, updatedAt),
    );
    member = {
      ledger_id: ledgerId,
      user_id: ctx.userId,
      role: "owner",
      updated_at: fallbackUpdatedAt,
    };
  }
  return member;
}

export function buildLedgerUpsertStatement(
  db: D1Database,
  ownerId: string,
  ledgerId: string,
  t: ChangeRow,
  fields: {
    statusToStore: string;
    sharingPaused: number;
    sharingPausedAt: number | null;
    allowMcpAccess: number;
    updatedAt: number;
    isDeleted: number;
  },
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO ledgers
             (user_id, id, name, start_date, end_date, note, status,
              sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, id) DO UPDATE SET
               name = excluded.name, start_date = excluded.start_date, end_date = excluded.end_date,
               note = excluded.note, status = excluded.status,
               sharing_paused = excluded.sharing_paused,
               sharing_paused_at = excluded.sharing_paused_at,
               allow_mcp_access = excluded.allow_mcp_access,
               updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
             WHERE excluded.updated_at > ledgers.updated_at`,
    )
    .bind(
      ownerId,
      ledgerId,
      t.name,
      t.start_date,
      t.end_date ?? null,
      t.note ?? null,
      fields.statusToStore,
      fields.sharingPaused,
      fields.sharingPausedAt,
      fields.allowMcpAccess,
      fields.updatedAt,
      fields.isDeleted,
    );
}
