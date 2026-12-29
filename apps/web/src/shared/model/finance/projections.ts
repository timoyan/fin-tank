import currency from "currency.js";
import { monthStatsExcludedCategoryIds } from "@/shared/model/finance/categoryStats";
import { tankMirrorFromFunding } from "@/shared/model/finance/fundingKinds";
import {
  affectsMonthProjection,
  affectsTankBalance,
} from "@/shared/model/finance/portfolio";
import type {
  SystemState,
  Tank,
  Transaction,
} from "@/shared/model/finance/types";

/**
 * 將金額折合 TWD。
 * 匯率語意：外幣單位／1 TWD（與 `/api/rates` 相同；例 USD≈0.0307）。
 * 優先使用單筆鎖定的 exchange_rate；缺省或無效時退回全域 rates。
 */
export function toTWD(
  amount: number,
  fromCurrency: string,
  rates: Record<string, number>,
  lockedRate?: number | null,
): number {
  if (fromCurrency === "TWD") return amount;
  const rate =
    lockedRate != null && lockedRate !== 0 ? lockedRate : rates[fromCurrency];
  if (!rate || rate === 0) return amount;
  return currency(amount).divide(rate).value;
}

function txToTWD(tx: Transaction, ratesMap: Record<string, number>): number {
  return toTWD(tx.amount, tx.currency, ratesMap, tx.exchange_rate);
}

/** 交易對水箱原生幣別的增減（同幣別直接用 amount，避免匯率來回失真） */
function txNativeDelta(
  tx: Transaction,
  tankCurrency: string,
  ratesMap: Record<string, number>,
): number {
  if ((tx.currency || "TWD") === (tankCurrency || "TWD")) {
    return tx.amount;
  }
  const val = txToTWD(tx, ratesMap);
  if (tankCurrency === "TWD") return val;
  return currency(val).multiply(ratesMap[tankCurrency] || 1.0).value;
}

/**
 * 自流水＋繳費推算水位（金標／重建用）。日常 UI 請用 `getTanksWithBalances`。
 */
export function projectTanksWithBalancesFromLedger(state: SystemState): Tank[] {
  const { fundingLocations, transactions, rates, bankBillPayments } = state;
  const ratesMap = rates.rates;

  const activeLocations = (fundingLocations || []).filter(
    (loc) => loc.is_deleted !== 1,
  );

  const currencyById = new Map<string, string>();
  const balanceMap = new Map<string, ReturnType<typeof currency>>();

  for (const loc of activeLocations) {
    currencyById.set(loc.id, loc.currency || "TWD");
    balanceMap.set(loc.id, currency(0));
  }

  // Single pass over transactions (O(N) vs pre-060 O(M * N))
  for (const tx of transactions || []) {
    if (!affectsTankBalance(tx)) continue;

    const srcPrev = balanceMap.get(tx.source_funding_id);
    if (srcPrev !== undefined) {
      const tankCurrency = currencyById.get(tx.source_funding_id) || "TWD";
      const nativeVal = txNativeDelta(tx, tankCurrency, ratesMap);
      if (tx.dest_funding_id !== null) {
        balanceMap.set(tx.source_funding_id, srcPrev.subtract(nativeVal));
      } else {
        balanceMap.set(tx.source_funding_id, srcPrev.add(nativeVal));
      }
    }

    if (tx.dest_funding_id !== null) {
      const destPrev = balanceMap.get(tx.dest_funding_id);
      if (destPrev !== undefined) {
        const tankCurrency = currencyById.get(tx.dest_funding_id) || "TWD";
        const nativeVal = txNativeDelta(tx, tankCurrency, ratesMap);
        balanceMap.set(tx.dest_funding_id, destPrev.add(nativeVal));
      }
    }
  }

  // Single pass over bankBillPayments (繳費金額固定 TWD；從扣款來源扣除)
  for (const payment of bankBillPayments || []) {
    if (payment.is_deleted === 1) continue;
    const payAmt = payment.amount;
    if (!(payAmt > 0)) continue;
    const prev = balanceMap.get(payment.debit_funding_id);
    if (prev === undefined) continue;

    const tankCurrency = currencyById.get(payment.debit_funding_id) || "TWD";

    if (tankCurrency === "TWD") {
      balanceMap.set(payment.debit_funding_id, prev.subtract(payAmt));
    } else {
      const native = currency(payAmt).multiply(
        ratesMap[tankCurrency] || 1,
      ).value;
      balanceMap.set(payment.debit_funding_id, prev.subtract(native));
    }
  }

  return activeLocations.map((loc) => {
    const tank = tankMirrorFromFunding(loc);
    const b = balanceMap.get(loc.id) || currency(0);
    return {
      ...tank,
      balance: b.value,
    };
  });
}

/**
 * 日常水位：讀 `fundingLocations.balance` 物化欄（O 帳戶數）。
 * 不掃流水。金標／重建請用 `projectTanksWithBalancesFromLedger`。
 */
export function getTanksWithBalances(state: SystemState): Tank[] {
  const activeLocations = (state.fundingLocations || []).filter(
    (loc) => loc.is_deleted !== 1,
  );
  return activeLocations.map((loc) => {
    const tank = tankMirrorFromFunding(loc);
    return {
      ...tank,
      balance: Number(loc.balance) || 0,
    };
  });
}

/** 試算表加總投影計算（略過「系統」群組科目，如初始化） */
export function getMonthProjection(
  state: SystemState,
  monthStr: string,
): Record<string, number> {
  const { transactions, rates } = state;
  const ratesMap = rates.rates;
  const projection: Record<string, number> = {};
  const excluded = monthStatsExcludedCategoryIds(state);

  const targetMonthPattern = monthStr.replace(".", "-");

  for (const tx of transactions) {
    if (!affectsMonthProjection(tx)) continue;
    if (excluded.has(tx.category_id)) continue;
    if (!tx.date.startsWith(targetMonthPattern)) continue;

    const amountTWD = txToTWD(tx, ratesMap);
    projection[tx.category_id] = currency(projection[tx.category_id] || 0).add(
      amountTWD,
    ).value;
  }

  return projection;
}

/** 年份各月份加總投影計算：單次遍歷交易列表並按月份分桶（O(N)），結果與分別呼叫 getMonthProjection 100% 一致 */
export function getYearProjections(
  state: SystemState,
  months: string[],
): Record<string, Record<string, number>> {
  const { transactions, rates } = state;
  const ratesMap = rates.rates;
  const excluded = monthStatsExcludedCategoryIds(state);

  const monthMap = new Map<string, string>();
  const projections: Record<string, Record<string, number>> = {};

  for (const m of months) {
    projections[m] = {};
    const prefix = m.replace(".", "-");
    monthMap.set(prefix, m);
  }

  for (const tx of transactions || []) {
    if (!affectsMonthProjection(tx)) continue;
    if (excluded.has(tx.category_id)) continue;
    const txPrefix = tx.date.slice(0, 7);
    const monthKey = monthMap.get(txPrefix);
    if (!monthKey) continue;

    const amountTWD = txToTWD(tx, ratesMap);
    projections[monthKey][tx.category_id] = currency(
      projections[monthKey][tx.category_id] || 0,
    ).add(amountTWD).value;
  }

  return projections;
}

/** 共享帳本合計：支出／收入／淨額 */
export function getLedgerTotals(
  state: Pick<SystemState, "ledgerExpenses">,
  ledgerId: string,
): {
  count: number;
  /** @deprecated 等同 expenseTWD；請改用 expenseTWD／incomeTWD／netTWD */
  totalTWD: number;
  expenseTWD: number;
  incomeTWD: number;
  netTWD: number;
  unsettledTWD: number;
  byCategoryId: Record<string, number>;
} {
  let count = 0;
  let expenseTWD = currency(0);
  let incomeTWD = currency(0);
  let unsettledTWD = currency(0);
  const byCategoryId: Record<string, number> = {};

  for (const e of state.ledgerExpenses || []) {
    if (e.is_deleted === 1) continue;
    if (e.ledger_id !== ledgerId) continue;
    count += 1;
    const isIncome = e.entry_type === "income";
    const cost = isIncome
      ? currency(e.amount_twd || 0)
      : currency(e.amount_twd || 0).add(e.fee_twd || 0);
    if (isIncome) {
      incomeTWD = incomeTWD.add(cost);
    } else {
      expenseTWD = expenseTWD.add(cost);
      if (!e.settled_tx_id) unsettledTWD = unsettledTWD.add(cost);
    }
    byCategoryId[e.category_id] = currency(
      byCategoryId[e.category_id] || 0,
    ).add(isIncome ? cost : cost).value;
  }

  const expenseVal = expenseTWD.value;
  const incomeVal = incomeTWD.value;
  return {
    count,
    totalTWD: expenseVal,
    expenseTWD: expenseVal,
    incomeTWD: incomeVal,
    netTWD: currency(incomeVal).subtract(expenseVal).value,
    unsettledTWD: unsettledTWD.value,
    byCategoryId,
  };
}

export type LedgerSettlementRow = {
  user_id: string;
  paid: number;
  share: number;
  /** paid − share；正＝多付／別人欠他 */
  net: number;
};

/**
 * 帳本內結算：只計有 cost_shares 的支出（舊資料未記分攤則略過）。
 * 收入不進淨額。
 */
export function getLedgerSettlement(
  state: Pick<SystemState, "ledgerExpenses">,
  ledgerId: string,
): LedgerSettlementRow[] {
  const byUser = new Map<string, { paid: number; share: number }>();

  const bump = (userId: string, field: "paid" | "share", amount: number) => {
    if (!userId || !amount) return;
    const prev = byUser.get(userId) || { paid: 0, share: 0 };
    prev[field] = currency(prev[field]).add(amount).value;
    byUser.set(userId, prev);
  };

  for (const e of state.ledgerExpenses || []) {
    if (e.is_deleted === 1) continue;
    if (e.ledger_id !== ledgerId) continue;
    if (e.entry_type === "income") continue;
    const shares = e.cost_shares || [];
    if (!shares.length) continue;
    for (const p of e.pay_splits || []) {
      bump(p.user_id, "paid", p.amount_twd || 0);
    }
    for (const s of shares) {
      bump(s.user_id, "share", s.amount_twd || 0);
    }
  }

  return Array.from(byUser.entries())
    .map(([user_id, v]) => ({
      user_id,
      paid: v.paid,
      share: v.share,
      net: currency(v.paid).subtract(v.share).value,
    }))
    .sort((a, b) => b.net - a.net);
}
