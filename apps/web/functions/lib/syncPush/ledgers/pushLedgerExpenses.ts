import {
  assertMoneySplitsFieldsStrict,
  hydrateSplits,
  primaryPayerUserId,
  serializeMoneySplits,
  validateSplits,
} from "#fn/ledgerSplits";
import { isSplitPartyAllowed } from "#fn/ledgers";
import { asRole, decideLedgerExpenseWrite } from "#fn/syncHelpers";
import {
  ensureCallerMembership,
  resolveLedgerOwner,
} from "#fn/syncPush/ledgers/helpers";
import type { ChangeRow, OwnerSnap, SyncPushContext } from "#fn/syncPush/types";

function parseReceiptsRaw(e: ChangeRow): unknown {
  if (Array.isArray(e.receipts)) return e.receipts;
  if (typeof e.receipts_json === "string" && e.receipts_json) {
    try {
      return JSON.parse(e.receipts_json);
    } catch {
      return [];
    }
  }
  return [];
}

function resolveExpenseReceiptFields(
  ledgerId: string,
  expId: string,
  e: ChangeRow,
): { receiptsJson: string | null; receiptUrl: string | null; source: string } {
  const receiptsRaw = parseReceiptsRaw(e);
  const hasReceipts = Array.isArray(receiptsRaw) && receiptsRaw.length > 0;
  const receiptsJson = hasReceipts
    ? JSON.stringify(
        receiptsRaw.slice(0, 8).map((r: Record<string, unknown>) => ({
          id: String(r.id || ""),
          content_type: String(r.content_type || "image/jpeg"),
          updated_at: Number(r.updated_at) || Date.now(),
        })),
      )
    : null;
  const firstReceiptId =
    hasReceipts &&
    receiptsRaw[0] &&
    typeof (receiptsRaw[0] as { id?: string }).id === "string"
      ? (receiptsRaw[0] as { id: string }).id
      : null;
  const receiptUrl = firstReceiptId
    ? `/api/receipt-image/${encodeURIComponent(ledgerId)}/${encodeURIComponent(expId)}/${encodeURIComponent(firstReceiptId)}`
    : ((e.receipt_url as string | null) ?? null);
  const source = hasReceipts
    ? "receipt"
    : e.source === "voice"
      ? "voice"
      : "manual";
  return { receiptsJson, receiptUrl, source };
}

async function areSplitMembersAllowed(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  ledgerId: string,
  ledgerOwnerId: string,
  splitUserIds: string[],
): Promise<boolean> {
  // Skip DB membership check for same-batch owner-only ledgers (solo)
  const memberCountRow = await ctx.db
    .prepare("SELECT COUNT(*) AS c FROM ledger_members WHERE ledger_id = ?")
    .bind(ledgerId)
    .first<{ c: number }>();
  if ((memberCountRow?.c ?? 0) <= 0) return true;

  for (const uidSplit of splitUserIds) {
    if (!(await isSplitPartyAllowed(ctx.db, ledgerId, uidSplit))) {
      if (!(ledgerOwnerCache.has(ledgerId) && uidSplit === ledgerOwnerId)) {
        return false;
      }
    }
  }
  return true;
}

async function authorizeLedgerExpenseRow(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  ledgerId: string,
  expId: string,
  e: ChangeRow,
): Promise<OwnerSnap | null> {
  const ledger = await resolveLedgerOwner(ctx, ledgerOwnerCache, ledgerId);
  if (!ledger || ledger.is_deleted === 1) {
    ctx.rejected.push({
      entity: "ledgerExpenses",
      id: expId,
      reason: "ledger not found",
    });
    return null;
  }

  const member = await ensureCallerMembership(
    ctx,
    ledgerId,
    ledger.user_id,
    Number(e.updated_at) || Date.now(),
    Date.now(),
  );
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
    return null;
  }
  if (expDecision.action === "skip") {
    return null;
  }
  return ledger;
}

function buildLedgerExpenseUpsertStatement(
  ctx: SyncPushContext,
  ledgerOwnerId: string,
  ledgerId: string,
  expId: string,
  e: ChangeRow,
  fields: {
    feeTwd: unknown;
    payerUserId: string | null;
    entryType: string;
    payJson: string | null;
    shareJson: string | null;
  },
): D1PreparedStatement {
  const createdBy =
    typeof e.created_by === "string" && e.created_by
      ? e.created_by
      : ctx.userId;
  const { receiptsJson, receiptUrl, source } = resolveExpenseReceiptFields(
    ledgerId,
    expId,
    e,
  );
  return ctx.db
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
      ledgerOwnerId,
      expId,
      ledgerId,
      e.date,
      e.category_id,
      e.amount_twd || 0,
      e.amount_foreign || 0,
      e.foreign_currency || null,
      fields.feeTwd,
      e.description ?? null,
      e.payer ?? null,
      fields.payerUserId,
      createdBy,
      receiptUrl,
      receiptsJson,
      e.voice_note_url ?? null,
      source,
      e.settled_tx_id ?? null,
      fields.entryType,
      fields.payJson,
      fields.shareJson,
      Number(e.updated_at) || Date.now(),
      e.is_deleted ? 1 : 0,
    );
}

async function processLedgerExpenseRow(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  e: ChangeRow,
): Promise<void> {
  const expId = String(e.id || "");
  const ledgerId = String(e.ledger_id || "");
  if (!expId || !ledgerId) return;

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
    return;
  }

  const ledger = await authorizeLedgerExpenseRow(
    ctx,
    ledgerOwnerCache,
    ledgerId,
    expId,
    e,
  );
  if (!ledger) return;

  const { entryType, pay, shares, cost } = hydrateSplits(e);
  const feeTwd = entryType === "income" ? 0 : e.fee_twd || 0;
  const splitErr = validateSplits(entryType, pay, shares, cost);
  if (splitErr) {
    ctx.rejected.push({
      entity: "ledgerExpenses",
      id: expId,
      reason: splitErr,
    });
    return;
  }

  const splitUserIds = [...new Set([...pay, ...shares].map((s) => s.user_id))];
  const membersOk = await areSplitMembersAllowed(
    ctx,
    ledgerOwnerCache,
    ledgerId,
    ledger.user_id,
    splitUserIds,
  );
  if (!membersOk) {
    ctx.rejected.push({
      entity: "ledgerExpenses",
      id: expId,
      reason: "split user_id must be a ledger member or participant",
    });
    return;
  }

  const payerUserId =
    primaryPayerUserId(pay) ||
    (typeof e.payer_user_id === "string" && e.payer_user_id
      ? e.payer_user_id
      : null);
  const payJson = serializeMoneySplits(pay);
  const shareJson =
    entryType === "income" ? null : serializeMoneySplits(shares);

  ctx.statements.push(
    buildLedgerExpenseUpsertStatement(ctx, ledger.user_id, ledgerId, expId, e, {
      feeTwd,
      payerUserId,
      entryType,
      payJson,
      shareJson,
    }),
  );
  ctx.processedCount++;
  ctx.dirtyLedgerIds.add(ledgerId);
}

/** Ledger expenses (auth by ledger membership; stored under ledger owner) */
export async function pushLedgerExpenses(
  ctx: SyncPushContext,
  ledgerOwnerCache: Map<string, OwnerSnap>,
  rows: ChangeRow[],
): Promise<void> {
  for (const e of rows) {
    await processLedgerExpenseRow(ctx, ledgerOwnerCache, e);
  }
}
