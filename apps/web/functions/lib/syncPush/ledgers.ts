import {
  assertMoneySplitsFieldsStrict,
  hydrateSplits,
  primaryPayerUserId,
  serializeMoneySplits,
  validateSplits,
} from "#fn/ledgerSplits";
import {
  ensureOwnerMember,
  findLedgerById,
  getMembership,
  isSplitPartyAllowed,
  normalizeLedgerStatus,
} from "#fn/ledgers";
import {
  asRole,
  decideLedgerCategoryWrite,
  decideLedgerExpenseWrite,
  decideLedgerUpdate,
  resolveSharingPausedFields,
} from "#fn/syncHelpers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

export async function applyLedgerSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): Promise<void> {
  /** In-request cache: ledger_id → owner snapshot */
  const ledgerOwnerCache = new Map<string, OwnerSnap>();

  async function resolveLedgerOwner(ledgerId: string): Promise<{
    user_id: string;
    is_deleted: number;
    sharing_paused: number;
    status: string;
  } | null> {
    const cached = ledgerOwnerCache.get(ledgerId);
    if (cached) return cached;
    const row = await findLedgerById(ctx.db, ledgerId);
    if (!row) return null;
    const snap = {
      user_id: row.user_id,
      is_deleted: row.is_deleted,
      sharing_paused: row.sharing_paused === 1 ? 1 : 0,
      status: row.status || "open",
    };
    ledgerOwnerCache.set(ledgerId, snap);
    return snap;
  }

  // --- Ledgers (membership-aware) ---
  if (Array.isArray(changes.ledgers)) {
    for (const t of changes.ledgers as ChangeRow[]) {
      const ledgerId = String(t.id || "");
      if (!ledgerId) continue;

      const existing = await findLedgerById(ctx.db, ledgerId);
      const updatedAt = Number(t.updated_at) || Date.now();
      const isDeleted = t.is_deleted ? 1 : 0;
      const statusToStore = normalizeLedgerStatus(t.status);
      const closing = statusToStore === "closed";

      if (!existing) {
        // Create: caller becomes owner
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
          ctx.db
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
              ctx.userId,
              ledgerId,
              t.name,
              t.start_date,
              t.end_date ?? null,
              t.note ?? null,
              statusToStore,
              sharingPaused,
              sharingPausedAt,
              allowMcpAccess,
              updatedAt,
              isDeleted,
            ),
        );
        ctx.statements.push(
          await ensureOwnerMember(ctx.db, ledgerId, ctx.userId, updatedAt),
        );
        ctx.processedCount++;
        ctx.dirtyLedgerIds.add(ledgerId);
        continue;
      }
      ledgerOwnerCache.set(ledgerId, {
        user_id: existing.user_id,
        is_deleted: existing.is_deleted,
        sharing_paused: existing.sharing_paused === 1 ? 1 : 0,
        status: existing.status || "open",
      });

      let member = await getMembership(ctx.db, ledgerId, ctx.userId);
      if (!member && existing.user_id === ctx.userId) {
        ctx.statements.push(
          await ensureOwnerMember(ctx.db, ledgerId, ctx.userId, updatedAt),
        );
        member = {
          ledger_id: ledgerId,
          user_id: ctx.userId,
          role: "owner",
          updated_at: updatedAt,
        };
      }
      if (!member) {
        ctx.rejected.push({
          entity: "ledgers",
          id: ledgerId,
          reason: "not a member",
        });
        continue;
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
        continue;
      }
      if (decision.action === "skip") {
        continue;
      }

      const ownerId = existing.user_id;
      const { sharingPaused, sharingPausedAt } = resolveSharingPausedFields(
        role,
        t,
        existing,
      );
      const allowMcpAccess =
        role === "owner" &&
        "allow_mcp_access" in t &&
        t.allow_mcp_access !== undefined
          ? t.allow_mcp_access === 0 || t.allow_mcp_access === false
            ? 0
            : 1
          : existing.allow_mcp_access === 0
            ? 0
            : 1;
      ctx.statements.push(
        ctx.db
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
            statusToStore,
            sharingPaused,
            sharingPausedAt,
            allowMcpAccess,
            updatedAt,
            isDeleted,
          ),
      );
      if (role === "owner") {
        ctx.statements.push(
          await ensureOwnerMember(ctx.db, ledgerId, ownerId, updatedAt),
        );
      }
      ctx.processedCount++;
      ctx.dirtyLedgerIds.add(ledgerId);
    }
  }

  // --- Ledger categories: membership + owner only; stored under ledger owner ---
  if (Array.isArray(changes.ledgerCategories)) {
    for (const c of changes.ledgerCategories as ChangeRow[]) {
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

      const ledger = await resolveLedgerOwner(ledgerId);
      if (!ledger || ledger.is_deleted === 1) {
        ctx.rejected.push({
          entity: "ledgerCategories",
          id: catId,
          reason: "ledger not found",
        });
        continue;
      }

      let member = await getMembership(ctx.db, ledgerId, ctx.userId);
      if (!member && ledger.user_id === ctx.userId) {
        ctx.statements.push(
          await ensureOwnerMember(
            ctx.db,
            ledgerId,
            ctx.userId,
            Number(c.updated_at) || Date.now(),
          ),
        );
        member = {
          ledger_id: ledgerId,
          user_id: ctx.userId,
          role: "owner",
          updated_at: Date.now(),
        };
      }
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

  // --- Ledger expenses (auth by ledger membership; stored under ledger owner) ---
  if (Array.isArray(changes.ledgerExpenses)) {
    for (const e of changes.ledgerExpenses as ChangeRow[]) {
      const expId = String(e.id || "");
      const ledgerId = String(e.ledger_id || "");
      if (!expId || !ledgerId) continue;

      const splitsStructErr = assertMoneySplitsFieldsStrict(
        e.pay_splits ?? e.pay_splits_json,
        e.cost_shares ?? e.cost_shares_json,
      );
      if (splitsStructErr) {
        ctx.rejected.push({
          entity: "ledgerExpenses",
          id: expId,
          reason: splitsStructErr,
        });
        continue;
      }

      const ledger = await resolveLedgerOwner(ledgerId);
      if (!ledger || ledger.is_deleted === 1) {
        ctx.rejected.push({
          entity: "ledgerExpenses",
          id: expId,
          reason: "ledger not found",
        });
        continue;
      }

      let member = await getMembership(ctx.db, ledgerId, ctx.userId);
      if (!member && ledger.user_id === ctx.userId) {
        ctx.statements.push(
          await ensureOwnerMember(
            ctx.db,
            ledgerId,
            ctx.userId,
            Number(e.updated_at) || Date.now(),
          ),
        );
        member = {
          ledger_id: ledgerId,
          user_id: ctx.userId,
          role: "owner",
          updated_at: Date.now(),
        };
      }
      const expDecision = decideLedgerExpenseWrite({
        role: member ? asRole(member.role) : null,
        ledger,
      });
      if (expDecision.action === "reject") {
        ctx.rejected.push({
          entity: "ledgerExpenses",
          id: expId,
          reason: expDecision.reason,
        });
        continue;
      }
      if (expDecision.action === "skip") {
        continue;
      }

      const { entryType, pay, shares, cost } = hydrateSplits(e);
      const feeTwd = entryType === "income" ? 0 : e.fee_twd || 0;

      const splitErr = validateSplits(entryType, pay, shares, cost);
      if (splitErr) {
        ctx.rejected.push({
          entity: "ledgerExpenses",
          id: expId,
          reason: splitErr,
        });
        continue;
      }

      const payerUserId =
        primaryPayerUserId(pay) ||
        (typeof e.payer_user_id === "string" && e.payer_user_id
          ? e.payer_user_id
          : null);

      // Skip DB membership check for same-batch owner-only ledgers (solo)
      const memberCountRow = await ctx.db
        .prepare("SELECT COUNT(*) AS c FROM ledger_members WHERE ledger_id = ?")
        .bind(ledgerId)
        .first<{ c: number }>();
      const hasMemberRows = (memberCountRow?.c ?? 0) > 0;
      const splitUserIds = [
        ...new Set([...pay, ...shares].map((s) => s.user_id)),
      ];
      if (hasMemberRows) {
        let badMember = false;
        for (const uidSplit of splitUserIds) {
          if (!(await isSplitPartyAllowed(ctx.db, ledgerId, uidSplit))) {
            if (
              !(ledgerOwnerCache.has(ledgerId) && uidSplit === ledger.user_id)
            ) {
              ctx.rejected.push({
                entity: "ledgerExpenses",
                id: expId,
                reason: "split user_id must be a ledger member or participant",
              });
              badMember = true;
              break;
            }
          }
        }
        if (badMember) continue;
      }

      const createdBy =
        typeof e.created_by === "string" && e.created_by
          ? e.created_by
          : ctx.userId;

      const payJson = serializeMoneySplits(pay);
      const shareJson =
        entryType === "income" ? null : serializeMoneySplits(shares);

      const receiptsRaw = Array.isArray(e.receipts)
        ? e.receipts
        : typeof e.receipts_json === "string" && e.receipts_json
          ? (() => {
              try {
                return JSON.parse(e.receipts_json as string);
              } catch {
                return [];
              }
            })()
          : [];
      const receiptsJson =
        Array.isArray(receiptsRaw) && receiptsRaw.length > 0
          ? JSON.stringify(
              receiptsRaw.slice(0, 8).map((r: Record<string, unknown>) => ({
                id: String(r.id || ""),
                content_type: String(r.content_type || "image/jpeg"),
                updated_at: Number(r.updated_at) || Date.now(),
              })),
            )
          : null;
      const firstReceiptId =
        Array.isArray(receiptsRaw) &&
        receiptsRaw[0] &&
        typeof (receiptsRaw[0] as { id?: string }).id === "string"
          ? (receiptsRaw[0] as { id: string }).id
          : null;
      const receiptUrl = firstReceiptId
        ? `/api/receipt-image/${encodeURIComponent(ledgerId)}/${encodeURIComponent(expId)}/${encodeURIComponent(firstReceiptId)}`
        : ((e.receipt_url as string | null) ?? null);
      const source =
        Array.isArray(receiptsRaw) && receiptsRaw.length > 0
          ? "receipt"
          : e.source === "voice"
            ? "voice"
            : "manual";

      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO ledger_expenses (
            user_id, id, ledger_id, date, category_id, amount_twd, amount_foreign, foreign_currency, fee_twd,
            description, payer, payer_user_id, created_by, receipt_url, receipts_json, voice_note_url, source,
            settled_tx_id, entry_type, pay_splits_json, cost_shares_json, updated_at, is_deleted
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            ledger_id = excluded.ledger_id, date = excluded.date, category_id = excluded.category_id,
            amount_twd = excluded.amount_twd, amount_foreign = excluded.amount_foreign,
            foreign_currency = excluded.foreign_currency, fee_twd = excluded.fee_twd,
            description = excluded.description, payer = excluded.payer,
            payer_user_id = excluded.payer_user_id, created_by = COALESCE(ledger_expenses.created_by, excluded.created_by),
            receipt_url = excluded.receipt_url, receipts_json = excluded.receipts_json,
            voice_note_url = excluded.voice_note_url,
            source = excluded.source, settled_tx_id = excluded.settled_tx_id,
            entry_type = excluded.entry_type,
            pay_splits_json = excluded.pay_splits_json,
            cost_shares_json = excluded.cost_shares_json,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > ledger_expenses.updated_at`,
          )
          .bind(
            ledger.user_id,
            expId,
            ledgerId,
            e.date,
            e.category_id,
            e.amount_twd || 0,
            e.amount_foreign || 0,
            e.foreign_currency || null,
            feeTwd,
            e.description ?? null,
            e.payer ?? null,
            payerUserId,
            createdBy,
            receiptUrl,
            receiptsJson,
            e.voice_note_url ?? null,
            source,
            e.settled_tx_id ?? null,
            entryType,
            payJson,
            shareJson,
            Number(e.updated_at) || Date.now(),
            e.is_deleted ? 1 : 0,
          ),
      );
      ctx.processedCount++;
      ctx.dirtyLedgerIds.add(ledgerId);
    }
  }
}
