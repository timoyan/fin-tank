/** Confirmed writer for bank bill payment drafts. */
import { isPayableFunding } from "#fn/mcp/createTransaction";
import {
  bumpFundingStatement,
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  notifyPersonalSafe,
  runAtomicBatch,
} from "./helpers";

export async function writeBankBillPay(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, description, nowMs } = ctx;
  const amount = Number(fields.amount);
  const bankId = String(fields.bank_id || "");
  const debit = String(fields.debit_funding_id || "");
  const ym = String(fields.bill_year_month || "");
  if (!(amount > 0) || !bankId || !debit || !/^\d{4}-\d{2}$/.test(ym)) {
    return { ok: false, message: "繳卡草稿欄位不完整", status: 400 };
  }
  const funding = await db
    .prepare(
      `SELECT id, kind, can_pay, currency, is_deleted FROM funding_locations
        WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(userId, debit)
    .first<{
      id: string;
      kind: string;
      can_pay: number;
      currency: string;
      is_deleted: number;
    }>();
  if (
    !funding ||
    funding.kind === "credit_card" ||
    !isPayableFunding(funding) ||
    (funding.currency || "TWD").toUpperCase() !== "TWD"
  ) {
    return { ok: false, message: "扣款水箱不可用", status: 409 };
  }
  const id = crypto.randomUUID();
  await runAtomicBatch(db, [
    db
      .prepare(
        `INSERT INTO bank_bill_payments
           (user_id, id, bank_id, bill_year_month, amount, currency, debit_funding_id, paid_at, note, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, 'TWD', ?, ?, ?, ?, 0)`,
      )
      .bind(userId, id, bankId, ym, amount, debit, nowMs, description, nowMs),
    bumpFundingStatement(db, userId, debit, -amount, nowMs),
  ]);
  await notifyPersonalSafe(env, userId, ["billPayments", "funding"], nowMs);
  return { ok: true, ref: { kind, id, view_path: "/personal" } };
}
