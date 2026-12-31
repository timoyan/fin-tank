/** Confirmed writer for personal loan payoff drafts. */
import { personalTxEditPath } from "#fn/mcp/createTransaction";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import {
  bumpFundingStatement,
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  loanPrepayTxId,
  notifyPersonalSafe,
  runAtomicBatch,
} from "./helpers";

export async function writeLoanPayoff(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, nowMs } = ctx;
  const loanId = String(fields.loan_id || "");
  const loan = await db
    .prepare(
      `SELECT id, name, status, balance, debit_funding_id, principal_category_id,
              fee_category_id, interest_category_id, currency
         FROM loans WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(userId, loanId)
    .first<{
      id: string;
      name: string;
      status: string;
      balance: number;
      debit_funding_id: string;
      principal_category_id: string;
      fee_category_id: string | null;
      interest_category_id: string;
      currency: string;
    }>();
  if (!loan) return { ok: false, message: "找不到貸款", status: 409 };
  if (loan.status === "paid_off") {
    return { ok: false, message: "貸款已還清", status: 409 };
  }
  const principal = Number(fields.principal || fields.amount || 0);
  const fee = Number(fields.fee || 0);
  if (!(principal > 0) || principal > loan.balance + 1e-9) {
    return { ok: false, message: "還本金額無效", status: 400 };
  }
  const date = String(fields.date || todayTaipeiYmd(nowMs));
  const prepayId = `chat-${nowMs}`;
  const principalTxId = loanPrepayTxId(loan.id, prepayId, "principal");
  const feeCat = loan.fee_category_id || loan.interest_category_id;
  const feeTxId = loanPrepayTxId(loan.id, prepayId, "fee");
  const nextBal = Math.max(0, loan.balance - principal);
  await runAtomicBatch(db, [
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, 0, 'cash')`,
      )
      .bind(
        userId,
        principalTxId,
        date,
        loan.principal_category_id,
        -principal,
        loan.debit_funding_id,
        `貸款提前清償還本 ${loan.name}`,
        loan.currency || "TWD",
        nowMs,
      ),
    bumpFundingStatement(db, userId, loan.debit_funding_id, -principal, nowMs),
    fee > 0
      ? db
          .prepare(
            `INSERT INTO transactions
               (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
                description, currency, exchange_rate, updated_at, is_deleted, kind)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, 0, 'cash')`,
          )
          .bind(
            userId,
            feeTxId,
            date,
            feeCat,
            -fee,
            loan.debit_funding_id,
            `貸款提前清償手續費 ${loan.name}`,
            loan.currency || "TWD",
            nowMs,
          )
      : null,
    fee > 0
      ? bumpFundingStatement(db, userId, loan.debit_funding_id, -fee, nowMs)
      : null,
    db
      .prepare(
        `UPDATE loans SET balance = ?, status = ?, updated_at = ?
          WHERE user_id = ? AND id = ?`,
      )
      .bind(
        nextBal,
        nextBal <= 0 ? "paid_off" : loan.status,
        nowMs,
        userId,
        loan.id,
      ),
  ]);
  await notifyPersonalSafe(
    env,
    userId,
    ["transactions", "funding", "loans", "stats"],
    nowMs,
  );
  return {
    ok: true,
    ref: {
      kind,
      id: principalTxId,
      view_path: personalTxEditPath(principalTxId),
    },
  };
}
