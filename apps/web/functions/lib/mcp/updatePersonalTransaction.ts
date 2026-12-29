/**
 * MCP update_personal_transaction — patch cash rows only.
 */
import currency from "currency.js";
import { authorize, recordAuthzAuditEvent } from "#fn/authz";
import {
  applyCashTransactionFundingEffects,
  type CreatedTransaction,
  type CreatePersonalTransactionInput,
  isTransferEligiblePair,
  loadFunding,
  loadTransaction,
  MCP_CREATE_PERSONAL_DIRTY_DOMAINS,
  personalTxCreateMcpPayload,
  validateCreateInput,
} from "#fn/mcp/createTransaction";
import { toolError } from "#fn/mcp/errors";
import type { McpAuthContext, McpToolResult } from "#fn/mcp/types";
import {
  notifyPersonalDirty,
  type PersonalNotifyEnv,
} from "#fn/personalNotify";

export type UpdatePersonalTransactionInput = {
  transaction_id: string;
  date?: string;
  amount?: number;
  currency?: string;
  exchange_rate?: number | null;
  source_funding_id?: string;
  dest_funding_id?: string | null;
  category_id?: string | null;
  description?: string | null;
  position_id?: unknown;
  quantity?: unknown;
};

const PATCH_KEYS = [
  "date",
  "amount",
  "currency",
  "exchange_rate",
  "source_funding_id",
  "dest_funding_id",
  "category_id",
  "description",
] as const;

type StoredTxRow = {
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
  position_id: string | null;
  quantity: number | null;
  is_deleted: number;
};

export function hasUpdatePatch(input: UpdatePersonalTransactionInput): boolean {
  for (const key of PATCH_KEYS) {
    if (Object.hasOwn(input, key)) return true;
  }
  return false;
}

function mergeToCreateInput(
  row: StoredTxRow,
  input: UpdatePersonalTransactionInput,
): CreatePersonalTransactionInput {
  const amountInput =
    input.amount !== undefined ? input.amount : Math.abs(row.amount);
  return {
    date: input.date ?? row.date,
    amount: amountInput,
    currency: input.currency ?? row.currency,
    exchange_rate:
      input.exchange_rate !== undefined
        ? input.exchange_rate
        : row.exchange_rate,
    source_funding_id: input.source_funding_id ?? row.source_funding_id,
    dest_funding_id:
      input.dest_funding_id !== undefined
        ? input.dest_funding_id
        : row.dest_funding_id,
    category_id: input.category_id ?? row.category_id,
    description:
      input.description !== undefined ? input.description : row.description,
  };
}

async function loadStoredRow(
  db: D1Database,
  userId: string,
  id: string,
): Promise<StoredTxRow | null> {
  const row = await db
    .prepare(
      `SELECT id, date, amount, currency, exchange_rate, category_id,
              source_funding_id, dest_funding_id, description, kind,
              position_id, quantity, is_deleted
       FROM transactions WHERE user_id = ? AND id = ?`,
    )
    .bind(userId, id)
    .first<StoredTxRow>();
  return row ?? null;
}

export async function updatePersonalTransaction(
  db: D1Database,
  userId: string,
  input: UpdatePersonalTransactionInput,
  opts?: {
    todayYmd?: string;
    nowMs?: number;
    notifyEnv?: PersonalNotifyEnv;
    auth?: McpAuthContext;
  },
): Promise<McpToolResult<CreatedTransaction>> {
  if (input.position_id != null || input.quantity != null) {
    return toolError("invalid_input", "不支援 position_id／quantity");
  }

  const txId = (input.transaction_id || "").trim();
  if (!txId) {
    return toolError("not_found", "transaction not found");
  }
  if (!hasUpdatePatch(input)) {
    return toolError("invalid_input", "至少須提供一個要更新的欄位");
  }

  const row = await loadStoredRow(db, userId, txId);
  const notFound = () => toolError("not_found", "transaction not found");
  if (!row) return notFound();
  // Missing/empty kind counts as cash (same as get/list mapTransactionRow).
  if (
    row.is_deleted !== 0 ||
    (row.kind && row.kind !== "cash") ||
    row.position_id != null ||
    row.quantity != null
  ) {
    return notFound();
  }

  const merged = mergeToCreateInput(row, input);
  const validated = validateCreateInput(merged, { todayYmd: opts?.todayYmd });
  if (!validated.ok) {
    return toolError("invalid_input", validated.message);
  }
  const v = validated.data;
  const nowMs = opts?.nowMs ?? Date.now();

  if (opts?.auth) {
    const checkIds = new Set<string>([
      row.source_funding_id,
      v.source_funding_id,
    ]);
    if (row.dest_funding_id) checkIds.add(row.dest_funding_id);
    if (v.dest_funding_id) checkIds.add(v.dest_funding_id);
    for (const fundingId of checkIds) {
      const decision = authorize(opts.auth, "personal.tx.update", {
        kind: "personal",
        ownerUserId: userId,
        fundingId,
      });
      if (!decision.allow) {
        await recordAuthzAuditEvent(db, {
          userId,
          principalKind: opts.auth.kind,
          grantId: opts.auth.grantId,
          capability: "personal.tx.update",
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

  // ponytail: unwind + UPDATE + re-apply are separate D1 calls (no cross-step atomicity);
  // a mid-way failure leaves balances off until focus/boot sync heals. Batch if that bites.
  await applyCashTransactionFundingEffects(
    db,
    userId,
    {
      amount: row.amount,
      source_funding_id: row.source_funding_id,
      dest_funding_id: row.dest_funding_id,
    },
    -1,
    nowMs,
  );

  await db
    .prepare(
      `UPDATE transactions SET
         date = ?, category_id = ?, amount = ?,
         source_funding_id = ?, dest_funding_id = ?,
         description = ?, currency = ?, exchange_rate = ?,
         updated_at = ?
       WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(
      v.date,
      v.category_id,
      storedAmount,
      v.source_funding_id,
      v.dest_funding_id,
      v.description,
      v.currency,
      v.exchange_rate,
      nowMs,
      userId,
      txId,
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

  const updated = await loadTransaction(db, userId, txId);
  if (!updated) {
    return toolError("internal", "更新後無法讀取交易");
  }

  await notifyPersonalDirty(
    opts?.notifyEnv ?? {},
    userId,
    MCP_CREATE_PERSONAL_DIRTY_DOMAINS,
    nowMs,
  );

  return { ok: true, data: updated };
}

/** MCP JSON success body for update (includes edit_path). */
export function personalTxUpdateMcpPayload(data: CreatedTransaction) {
  return personalTxCreateMcpPayload(data);
}
