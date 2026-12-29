/**
 * MCP create_personal_transaction — validate + insert (cash kind only).
 */
import currency from "currency.js";
import { authorize, recordAuthzAuditEvent } from "#fn/authz";
import { bumpFundingBalance } from "#fn/mcp/catalog";
import { toolError } from "#fn/mcp/errors";
import {
  hashIdempotencyPayload,
  lookupIdempotency,
  storeIdempotency,
} from "#fn/mcp/idempotency";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import type { McpAuthContext, McpToolResult } from "#fn/mcp/types";
import {
  notifyPersonalDirty,
  type PersonalNotifyEnv,
} from "#fn/personalNotify";
import {
  domainsFromOutboundChanges,
  type SyncInvalidateDomain,
} from "#fn/syncInvalidate";

export type CreatePersonalTransactionInput = {
  date?: string;
  amount?: number;
  currency?: string;
  exchange_rate?: number | null;
  source_funding_id?: string;
  dest_funding_id?: string | null;
  category_id?: string | null;
  description?: string | null;
  idempotency_key?: string | null;
  /** Forbidden in v1 */
  position_id?: unknown;
  quantity?: unknown;
  id?: unknown;
};

export type CreatedTransaction = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  category_id: string;
  source_funding_id: string;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
  updated_at: number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Personal read domains invalidated after MCP create (ADR 110 wire); same map as client push. */
export const MCP_CREATE_PERSONAL_DIRTY_DOMAINS: readonly SyncInvalidateDomain[] =
  domainsFromOutboundChanges({ transactions: [{}] });

/**
 * Web SPA path to open cash tx edit drawer (ADR 128).
 * Blank id yields `/personal?tx=`; successful creates always use a non-empty id (UUID).
 */
export function personalTxEditPath(transactionId: string): string {
  const id = transactionId.trim();
  return `/personal?tx=${encodeURIComponent(id)}`;
}

export type CreatedTransactionMcpPayload = CreatedTransaction & {
  edit_path: string;
};

/** MCP success body for create_personal_transaction (new row or idempotency replay). */
export function personalTxCreateMcpPayload(
  data: CreatedTransaction,
): CreatedTransactionMcpPayload {
  return { ...data, edit_path: personalTxEditPath(data.id) };
}

export type ValidatedCreate = {
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  source_funding_id: string;
  dest_funding_id: string | null;
  category_id: string;
  description: string | null;
  is_transfer: boolean;
};

/** Minimal funding row for transfer eligibility (mirrors product listTransferEligible). */
export type TransferFundingRow = {
  id: string;
  kind: string;
  currency: string;
  can_pay: number;
  is_deleted: number;
};

/** Align with client `isPayableFunding`. */
export function isPayableFunding(loc: TransferFundingRow): boolean {
  if (loc.is_deleted === 1) return false;
  if (loc.kind === "other") return loc.can_pay === 1;
  return true;
}

/**
 * Align with client `listTransferEligible` (default transfer, not allowCreditCard bill path):
 * source payable + not credit_card; dest payable + not credit_card + same currency.
 */
export function isTransferEligiblePair(
  source: TransferFundingRow,
  dest: TransferFundingRow,
): { ok: true } | { ok: false; message: string } {
  if (source.is_deleted === 1 || dest.is_deleted === 1) {
    return { ok: false, message: "水箱不存在" };
  }
  if (source.id === dest.id) {
    return { ok: false, message: "轉帳目的地不可與來源相同" };
  }
  if (!isPayableFunding(source) || source.kind === "credit_card") {
    return { ok: false, message: "來源水箱不可用於轉帳" };
  }
  if (!isPayableFunding(dest) || dest.kind === "credit_card") {
    return { ok: false, message: "目的水箱不可用於轉帳" };
  }
  const srcCcy = (source.currency || "TWD").toUpperCase();
  const dstCcy = (dest.currency || "TWD").toUpperCase();
  if (srcCcy !== dstCcy) {
    return { ok: false, message: "轉帳雙方幣別必須相同" };
  }
  return { ok: true };
}

/**
 * Web payoffCreditCard path: source payable non-card; dest credit_card; same currency.
 */
export function isPayoffEligiblePair(
  source: TransferFundingRow,
  dest: TransferFundingRow,
): { ok: true } | { ok: false; message: string } {
  if (source.is_deleted === 1 || dest.is_deleted === 1) {
    return { ok: false, message: "水箱不存在" };
  }
  if (source.id === dest.id) {
    return { ok: false, message: "轉帳目的地不可與來源相同" };
  }
  if (!isPayableFunding(source) || source.kind === "credit_card") {
    return { ok: false, message: "來源水箱不可用於繳卡" };
  }
  if (!isPayableFunding(dest) || dest.kind !== "credit_card") {
    return { ok: false, message: "目的必須是信用卡" };
  }
  const srcCcy = (source.currency || "TWD").toUpperCase();
  const dstCcy = (dest.currency || "TWD").toUpperCase();
  if (srcCcy !== dstCcy) {
    return { ok: false, message: "繳卡雙方幣別必須相同" };
  }
  return { ok: true };
}

/**
 * Pure validation (no D1). Callers may pass `todayYmd` for deterministic tests.
 */
export function validateCreateInput(
  input: CreatePersonalTransactionInput,
  opts?: { todayYmd?: string },
): { ok: true; data: ValidatedCreate } | { ok: false; message: string } {
  if (input.position_id != null || input.quantity != null) {
    return { ok: false, message: "不支援 position_id／quantity" };
  }
  if (input.id != null) {
    return { ok: false, message: "不可指定既有交易 id" };
  }

  const date = typeof input.date === "string" ? input.date.trim() : "";
  if (!date || !DATE_RE.test(date)) {
    return { ok: false, message: "date 必填且須為 YYYY-MM-DD" };
  }
  const today = opts?.todayYmd ?? todayTaipeiYmd();
  if (date > today) {
    return { ok: false, message: "不可建立未來日期的交易" };
  }

  const amountRaw = input.amount;
  if (
    typeof amountRaw !== "number" ||
    !Number.isFinite(amountRaw) ||
    amountRaw <= 0
  ) {
    return { ok: false, message: "amount 須為正數" };
  }
  const amountAbs = currency(amountRaw).value;

  const source = input.source_funding_id?.trim();
  if (!source) {
    return { ok: false, message: "source_funding_id 必填" };
  }

  const dest =
    input.dest_funding_id == null || input.dest_funding_id === ""
      ? null
      : String(input.dest_funding_id).trim();
  const is_transfer = dest != null;
  if (is_transfer && dest === source) {
    return { ok: false, message: "轉帳目的地不可與來源相同" };
  }

  const currencyCode =
    typeof input.currency === "string" && input.currency.trim()
      ? input.currency.trim().toUpperCase()
      : "TWD";

  let exchange_rate = 1;
  if (currencyCode === "TWD") {
    exchange_rate = 1;
  } else {
    const rate = input.exchange_rate;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate === 0) {
      return { ok: false, message: "非 TWD 時 exchange_rate 必填且不可為 0" };
    }
    exchange_rate = rate;
  }

  const category_id =
    typeof input.category_id === "string" && input.category_id.trim()
      ? input.category_id.trim()
      : is_transfer
        ? "system-transfer"
        : "";

  if (!is_transfer && !category_id) {
    return { ok: false, message: "category_id 必填" };
  }

  return {
    ok: true,
    data: {
      date,
      amount: amountAbs,
      currency: currencyCode,
      exchange_rate,
      source_funding_id: source,
      dest_funding_id: dest,
      category_id,
      description:
        input.description == null || input.description === ""
          ? null
          : String(input.description),
      is_transfer,
    },
  };
}

export async function loadTransaction(
  db: D1Database,
  userId: string,
  id: string,
): Promise<CreatedTransaction | null> {
  const row = await db
    .prepare(
      `SELECT id, date, amount, currency, exchange_rate, category_id,
              source_funding_id, dest_funding_id, description, kind, updated_at
       FROM transactions WHERE user_id = ? AND id = ?`,
    )
    .bind(userId, id)
    .first<CreatedTransaction>();
  return row || null;
}

/** Apply or reverse funding balance deltas for a stored cash/transfer row (direction 1 = apply, -1 = unwind). */
export async function applyCashTransactionFundingEffects(
  db: D1Database,
  userId: string,
  tx: {
    amount: number;
    source_funding_id: string;
    dest_funding_id: string | null;
  },
  direction: 1 | -1,
  nowMs: number,
): Promise<void> {
  const stored = tx.amount;
  const m = direction;
  if (tx.dest_funding_id) {
    await bumpFundingBalance(
      db,
      userId,
      tx.source_funding_id,
      m * -stored,
      nowMs,
    );
    await bumpFundingBalance(db, userId, tx.dest_funding_id, m * stored, nowMs);
  } else {
    await bumpFundingBalance(
      db,
      userId,
      tx.source_funding_id,
      m * stored,
      nowMs,
    );
  }
}

export async function loadFunding(
  db: D1Database,
  userId: string,
  id: string,
): Promise<TransferFundingRow | null> {
  return (
    (await db
      .prepare(
        `SELECT id, kind, currency, can_pay, is_deleted
         FROM funding_locations
         WHERE user_id = ? AND id = ? LIMIT 1`,
      )
      .bind(userId, id)
      .first<TransferFundingRow>()) || null
  );
}

export async function createPersonalTransaction(
  db: D1Database,
  userId: string,
  grantId: string,
  input: CreatePersonalTransactionInput,
  opts?: {
    todayYmd?: string;
    nowMs?: number;
    notifyEnv?: PersonalNotifyEnv;
    auth?: McpAuthContext;
  },
): Promise<McpToolResult<CreatedTransaction>> {
  const validated = validateCreateInput(input, { todayYmd: opts?.todayYmd });
  if (!validated.ok) {
    return toolError("invalid_input", validated.message);
  }
  const v = validated.data;
  const nowMs = opts?.nowMs ?? Date.now();

  if (opts?.auth) {
    const checkIds = v.dest_funding_id
      ? [v.source_funding_id, v.dest_funding_id]
      : [v.source_funding_id];
    for (const fundingId of checkIds) {
      const decision = authorize(opts.auth, "personal.tx.write", {
        kind: "personal",
        ownerUserId: userId,
        fundingId,
      });
      if (!decision.allow) {
        await recordAuthzAuditEvent(db, {
          userId,
          principalKind: opts.auth.kind,
          grantId: opts.auth.grantId,
          capability: "personal.tx.write",
          resourceType: "personal",
          resourceId: fundingId,
          decision: "deny",
          reason: decision.reason,
          now: nowMs,
        });
        return toolError("forbidden", "此授權未允許存取該水箱");
      }
    }
  }

  const hashFields: Record<string, unknown> = {
    date: v.date,
    amount: v.amount,
    currency: v.currency,
    exchange_rate: v.exchange_rate,
    source_funding_id: v.source_funding_id,
    dest_funding_id: v.dest_funding_id,
    category_id: v.category_id,
    description: v.description,
  };

  const idemKey =
    typeof input.idempotency_key === "string" && input.idempotency_key.trim()
      ? input.idempotency_key.trim()
      : null;

  let requestHash: string | null = null;
  if (idemKey) {
    requestHash = await hashIdempotencyPayload(hashFields);
    const looked = await lookupIdempotency(
      db,
      userId,
      grantId,
      idemKey,
      requestHash,
      nowMs,
    );
    if (looked.status === "conflict") {
      return toolError("conflict", "冪等鍵衝突：內容與先前請求不同");
    }
    if (looked.status === "hit") {
      const existing = await loadTransaction(db, userId, looked.transaction_id);
      if (existing) return { ok: true, data: existing };
      return toolError("conflict", "冪等鍵指向的交易不存在");
    }
  }

  const sourceRow = await loadFunding(db, userId, v.source_funding_id);
  if (!sourceRow || sourceRow.is_deleted === 1) {
    return toolError("not_found", "來源水箱不存在");
  }

  if (v.dest_funding_id) {
    const destRow = await loadFunding(db, userId, v.dest_funding_id);
    if (!destRow || destRow.is_deleted === 1) {
      return toolError("not_found", "目的水箱不存在");
    }
    const eligible = isTransferEligiblePair(sourceRow, destRow);
    if (!eligible.ok) {
      return toolError("invalid_input", eligible.message);
    }
    // Transfer currency follows funding pair (product: same currency).
    if ((sourceRow.currency || "TWD").toUpperCase() !== v.currency) {
      return toolError("invalid_input", "轉帳 currency 須與水箱幣別一致");
    }
  }

  let categoryType: string | null = null;
  const cat = await db
    .prepare(
      `SELECT id, type FROM categories
       WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(userId, v.category_id)
    .first<{ id: string; type: string }>();

  if (!cat) {
    if (v.is_transfer && v.category_id === "system-transfer") {
      // Allow default transfer category even if not seeded for this user.
      categoryType = "expense";
    } else {
      return toolError("not_found", "科目不存在");
    }
  } else {
    categoryType = cat.type;
  }

  let storedAmount = v.amount;
  if (!v.is_transfer) {
    if (categoryType === "expense") {
      storedAmount = currency(v.amount).multiply(-1).value;
    } else if (categoryType === "income") {
      storedAmount = v.amount;
    } else {
      return toolError("invalid_input", "科目類型無效");
    }
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO transactions
         (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
          description, currency, exchange_rate, updated_at, is_deleted, kind,
          position_id, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'cash', NULL, NULL)`,
    )
    .bind(
      userId,
      id,
      v.date,
      v.category_id,
      storedAmount,
      v.source_funding_id,
      v.dest_funding_id,
      v.description,
      v.currency,
      v.exchange_rate,
      nowMs,
    )
    .run();

  await applyCashTransactionFundingEffects(
    db,
    userId,
    {
      amount: storedAmount,
      source_funding_id: v.source_funding_id,
      dest_funding_id: v.dest_funding_id,
    },
    1,
    nowMs,
  );

  if (idemKey && requestHash) {
    await storeIdempotency(db, {
      userId,
      grantId,
      idempotencyKey: idemKey,
      requestHash,
      transactionId: id,
      nowMs,
    });
  }

  const created = await loadTransaction(db, userId, id);
  if (!created) {
    // D1 row may already exist; personal_dirty skipped — user relies on focus/boot sync
    // (same swallow pattern as notifyPersonalDirty).
    return toolError("internal", "建立後無法讀取交易");
  }

  await notifyPersonalDirty(
    opts?.notifyEnv ?? {},
    userId,
    MCP_CREATE_PERSONAL_DIRTY_DOMAINS,
    nowMs,
  );

  return { ok: true, data: created };
}
