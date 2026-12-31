import {
  ensureOwnerMember,
  findLedgerById,
  normalizeLedgerStatus,
} from "#fn/ledgers";
import {
  asRole,
  decideLedgerUpdate,
  resolveSharingPausedFields,
} from "#fn/syncHelpers";
import {
  buildLedgerUpsertStatement,
  ensureCallerMembership,
} from "#fn/syncPush/ledgers/helpers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

function resolveAllowMcpAccessForUpdate(
  role: ReturnType<typeof asRole>,
  t: ChangeRow,
  existingAllowMcpAccess: number | boolean | null | undefined,
): number {
  if (
    role === "owner" &&
    "allow_mcp_access" in t &&
    t.allow_mcp_access !== undefined
  ) {
    return t.allow_mcp_access === 0 || t.allow_mcp_access === false ? 0 : 1;
  }
  return existingAllowMcpAccess === 0 ? 0 : 1;
}

async function createLedgerRow(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  ledgerId: string,
  t: ChangeRow,
  statusToStore: string,
  updatedAt: number,
  isDeleted: number,
): Promise<void> {
  const sharingPaused = t.sharing_paused === 1 ? 1 : 0;
  const sharingPausedAt =
    typeof t.sharing_paused_at === "number" ? t.sharing_paused_at : null;
  const allowMcpAccess =
    t.allow_mcp_access === 0 || t.allow_mcp_access === false ? 0 : 1;
  ledgerOwnerCache.set(ledgerId, {
    user_id: ctx.userId,
    is_deleted: isDeleted,
    sharing_paused: sharingPaused,
    status: statusToStore,
  });
  ctx.statements.push(
    buildLedgerUpsertStatement(ctx.db, ctx.userId, ledgerId, t, {
      statusToStore,
      sharingPaused,
      sharingPausedAt,
      allowMcpAccess,
      updatedAt,
      isDeleted,
    }),
  );
  ctx.statements.push(
    await ensureOwnerMember(ctx.db, ledgerId, ctx.userId, updatedAt),
  );
  ctx.processedCount++;
  ctx.dirtyLedgerIds.add(ledgerId);
}

async function updateExistingLedgerRow(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  existing: NonNullable<Awaited<ReturnType<typeof findLedgerById>>>,
  ledgerId: string,
  t: ChangeRow,
  statusToStore: string,
  updatedAt: number,
  isDeleted: number,
): Promise<void> {
  const closing = statusToStore === "closed";
  ledgerOwnerCache.set(ledgerId, {
    user_id: existing.user_id,
    is_deleted: existing.is_deleted,
    sharing_paused: existing.sharing_paused === 1 ? 1 : 0,
    status: existing.status || "open",
  });

  const member = await ensureCallerMembership(
    ctx,
    ledgerId,
    existing.user_id,
    updatedAt,
    updatedAt,
  );
  if (!member) {
    ctx.rejected.push({
      entity: "ledgers",
      id: ledgerId,
      reason: "not a member",
    });
    return;
  }

  const role = asRole(member.role);
  const decision = decideLedgerUpdate({
    role,
    existing,
    isDeleted: isDeleted === 1,
    closing,
  });
  if (decision.action === "reject") {
    ctx.rejected.push({
      entity: "ledgers",
      id: ledgerId,
      reason: decision.reason,
    });
    return;
  }
  if (decision.action === "skip") {
    return;
  }

  const ownerId = existing.user_id;
  const { sharingPaused, sharingPausedAt } = resolveSharingPausedFields(
    role,
    t,
    existing,
  );
  const allowMcpAccess = resolveAllowMcpAccessForUpdate(
    role,
    t,
    existing.allow_mcp_access,
  );
  ctx.statements.push(
    buildLedgerUpsertStatement(ctx.db, ownerId, ledgerId, t, {
      statusToStore,
      sharingPaused,
      sharingPausedAt,
      allowMcpAccess,
      updatedAt,
      isDeleted,
    }),
  );
  if (role === "owner") {
    ctx.statements.push(
      await ensureOwnerMember(ctx.db, ledgerId, ownerId, updatedAt),
    );
  }
  ctx.processedCount++;
  ctx.dirtyLedgerIds.add(ledgerId);
}

/** Ledgers (membership-aware) */
export async function pushLedgers(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  rows: ChangeRow[],
): Promise<void> {
  for (const t of rows) {
    const ledgerId = String(t.id || "");
    if (!ledgerId) continue;

    const existing = await findLedgerById(ctx.db, ledgerId);
    const updatedAt = Number(t.updated_at) || Date.now();
    const isDeleted = t.is_deleted ? 1 : 0;
    const statusToStore = normalizeLedgerStatus(t.status);

    if (!existing) {
      await createLedgerRow(
        ctx,
        ledgerOwnerCache,
        ledgerId,
        t,
        statusToStore,
        updatedAt,
        isDeleted,
      );
      continue;
    }
    await updateExistingLedgerRow(
      ctx,
      ledgerOwnerCache,
      existing,
      ledgerId,
      t,
      statusToStore,
      updatedAt,
      isDeleted,
    );
  }
}
