/**
 * Shared-ledger settlement. Same rules as SPA `getLedgerSettlement`:
 * skip deleted, skip income, skip expenses with empty cost shares,
 * net = paid − share, sort by net descending.
 * Workers must not import the SPA module.
 */
import currency from "currency.js";
import { hydrateSplits, type MoneySplit } from "#fn/ledgerSplits";

export type LedgerSettlementInput = {
  ledger_id: string;
  is_deleted?: number;
  entry_type?: string | null;
  amount_twd?: number | null;
  fee_twd?: number | null;
  payer_user_id?: string | null;
  pay_splits?: MoneySplit[] | null;
  cost_shares?: MoneySplit[] | null;
  pay_splits_json?: string | null;
  cost_shares_json?: string | null;
};

export type LedgerSettlementRow = {
  user_id: string;
  paid: number;
  share: number;
  net: number;
};

export type LedgerSettlementResult = {
  rows: LedgerSettlementRow[];
  /** Expenses that entered the net (non-empty cost shares, not income). */
  expense_count: number;
  /** Non-income expenses skipped because cost shares are empty. */
  skipped_legacy_count: number;
};

/** Same headline as the ledger card: net = income − expense. Not the per-person settlement net. */
export type LedgerBookTotals = {
  count: number;
  expense_twd: number;
  income_twd: number;
  net_twd: number;
};

export function ledgerBookTotals(
  expenses: readonly LedgerSettlementInput[],
  ledgerId: string,
): LedgerBookTotals {
  let count = 0;
  let expense = currency(0);
  let income = currency(0);
  for (const e of expenses) {
    if (e.is_deleted === 1) continue;
    if (e.ledger_id !== ledgerId) continue;
    count += 1;
    const isIncome = e.entry_type === "income";
    const cost = isIncome
      ? currency(e.amount_twd || 0)
      : currency(e.amount_twd || 0).add(e.fee_twd || 0);
    if (isIncome) income = income.add(cost);
    else expense = expense.add(cost);
  }
  return {
    count,
    expense_twd: expense.value,
    income_twd: income.value,
    net_twd: currency(income.value).subtract(expense.value).value,
  };
}

export function ledgerSettlement(
  expenses: readonly LedgerSettlementInput[],
  ledgerId: string,
): LedgerSettlementResult {
  const byUser = new Map<string, { paid: number; share: number }>();
  let expense_count = 0;
  let skipped_legacy_count = 0;

  const bump = (userId: string, field: "paid" | "share", amount: number) => {
    if (!userId || !amount) return;
    const prev = byUser.get(userId) || { paid: 0, share: 0 };
    prev[field] = currency(prev[field]).add(amount).value;
    byUser.set(userId, prev);
  };

  for (const expense of expenses) {
    if (expense.is_deleted === 1) continue;
    if (expense.ledger_id !== ledgerId) continue;
    if (expense.entry_type === "income") continue;
    const { pay, shares } = hydrateSplits(expense);
    if (!shares.length) {
      skipped_legacy_count += 1;
      continue;
    }
    expense_count += 1;
    for (const row of pay) bump(row.user_id, "paid", row.amount_twd || 0);
    for (const row of shares) bump(row.user_id, "share", row.amount_twd || 0);
  }

  const rows = Array.from(byUser.entries())
    .map(([user_id, value]) => ({
      user_id,
      paid: value.paid,
      share: value.share,
      net: currency(value.paid).subtract(value.share).value,
    }))
    .sort((a, b) => b.net - a.net);

  return { rows, expense_count, skipped_legacy_count };
}
