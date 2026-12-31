/** Confirmed writer for shared ledger expense/income drafts. */
import { createLedgerExpense } from "#fn/mcp/createLedgerExpense";
import {
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  ensureChatGrant,
  findIdempotentWrite,
} from "./helpers";

export async function writeLedgerEntry(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, description, nowMs, draftId, actor } =
    ctx;
  const grantId = await ensureChatGrant(db, userId);
  let result: Awaited<ReturnType<typeof createLedgerExpense>>;
  try {
    result = await createLedgerExpense(
      db,
      {
        userId,
        grantId,
        scopes: [],
        principal: actor,
      },
      {
        ledger_id: String(fields.ledger_id || ""),
        date: String(fields.date || ""),
        entry_type: kind === "ledger_income" ? "income" : "expense",
        amount_twd: Number(fields.amount),
        category_id: String(fields.category_id || ""),
        description,
        idempotency_key: draftId,
      },
      {
        nowMs,
        notifyEnv: { DB: db, USER_PRESENCE: env.USER_PRESENCE as never },
      },
    );
  } catch {
    const landed = await findIdempotentWrite(db, userId, draftId);
    if (landed) {
      return { ok: true, ref: { kind, id: landed, view_path: "/share" } };
    }
    throw new Error("確認寫入失敗");
  }
  if (!result.ok) {
    const landed = await findIdempotentWrite(db, userId, draftId);
    if (landed) {
      return { ok: true, ref: { kind, id: landed, view_path: "/share" } };
    }
    const status =
      result.code === "forbidden"
        ? 403
        : result.code === "not_found"
          ? 403
          : 409;
    return { ok: false, message: result.message, status };
  }
  return {
    ok: true,
    ref: { kind, id: result.data.id, view_path: "/share" },
  };
}
