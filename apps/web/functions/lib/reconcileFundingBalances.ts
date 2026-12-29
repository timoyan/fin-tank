import currency from "currency.js";
import { type BalanceTx, projectNativeBalances } from "#fn/mcp/catalog";
import { loadExchangeRates } from "#fn/mcp/projections";

const EPS = 0.02;

type BillRow = {
  amount: number;
  debit_funding_id: string;
  is_deleted?: number;
};

/** Apply TWD bill debits (and FX for non-TWD tanks) onto a projected map. */
export function applyBillDebitsToBalances(
  balances: Map<string, number>,
  currencyById: Map<string, string>,
  bills: ReadonlyArray<BillRow>,
  rates: Record<string, number>,
): void {
  for (const payment of bills) {
    if (payment.is_deleted === 1 || !(payment.amount > 0)) continue;
    if (!balances.has(payment.debit_funding_id)) continue;
    const tankCcy = currencyById.get(payment.debit_funding_id) || "TWD";
    const native =
      tankCcy === "TWD"
        ? payment.amount
        : currency(payment.amount).multiply(rates[tankCcy] || 1).value;
    const prev = balances.get(payment.debit_funding_id) || 0;
    balances.set(
      payment.debit_funding_id,
      currency(prev).subtract(native).value,
    );
  }
}

/**
 * Rewrite `funding_locations.balance` from full D1 ledger + bill payments.
 * Sync LWW can land a wrong client balance; this makes D1 match the ledger.
 * Returns rows that were corrected (for push response → client store).
 */
export async function reconcileFundingBalancesFromLedger(
  db: D1Database,
  userId: string,
  nowMs: number = Date.now(),
): Promise<Array<{ id: string; balance: number; updated_at: number }>> {
  const rates = await loadExchangeRates(db);

  const { results: funds } = await db
    .prepare(
      `SELECT id, currency, balance FROM funding_locations
       WHERE user_id = ? AND is_deleted = 0`,
    )
    .bind(userId)
    .all<{ id: string; currency: string; balance: number }>();

  if (!funds?.length) return [];

  const { results: txs } = await db
    .prepare(
      `SELECT id, amount, currency, exchange_rate, source_funding_id,
              dest_funding_id, is_deleted, kind
       FROM transactions WHERE user_id = ?`,
    )
    .bind(userId)
    .all<BalanceTx>();

  const { results: bills } = await db
    .prepare(
      `SELECT amount, debit_funding_id, is_deleted
       FROM bank_bill_payments WHERE user_id = ?`,
    )
    .bind(userId)
    .all<BillRow>();

  const funding = funds.map((f) => ({
    id: f.id,
    currency: f.currency || "TWD",
  }));
  const balances = projectNativeBalances(funding, txs || [], rates);
  const currencyById = new Map(funding.map((f) => [f.id, f.currency || "TWD"]));
  applyBillDebitsToBalances(balances, currencyById, bills || [], rates);

  const stmts: D1PreparedStatement[] = [];
  const corrected: Array<{ id: string; balance: number; updated_at: number }> =
    [];
  for (const f of funds) {
    const next = balances.get(f.id) ?? 0;
    const stored = Number(f.balance) || 0;
    if (Math.abs(stored - next) <= EPS) continue;
    stmts.push(
      db
        .prepare(
          `UPDATE funding_locations
           SET balance = ?, updated_at = ?
           WHERE user_id = ? AND id = ? AND is_deleted = 0`,
        )
        .bind(next, nowMs, userId, f.id),
    );
    corrected.push({ id: f.id, balance: next, updated_at: nowMs });
  }

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
  return corrected;
}

/** Current active funding balances (after reconcile) for push → client snap. */
export async function listFundingBalanceRows(
  db: D1Database,
  userId: string,
): Promise<Array<{ id: string; balance: number; updated_at: number }>> {
  const { results } = await db
    .prepare(
      `SELECT id, balance, updated_at FROM funding_locations
       WHERE user_id = ? AND is_deleted = 0`,
    )
    .bind(userId)
    .all<{ id: string; balance: number; updated_at: number }>();
  return (results || []).map((r) => ({
    id: r.id,
    balance: Number(r.balance) || 0,
    updated_at: Number(r.updated_at) || 0,
  }));
}

/** True when push may have changed materialized balances. */
export function syncPushNeedsBalanceReconcile(
  changes: Record<string, unknown>,
): boolean {
  for (const key of [
    "transactions",
    "bankBillPayments",
    "fundingLocations",
  ] as const) {
    const rows = changes[key];
    if (Array.isArray(rows) && rows.length > 0) return true;
  }
  return false;
}
