/**
 * Personal year cashflow stats from D1 (Web month-report; sync unchanged).
 */
import currency from "currency.js";
import {
  type ExchangeRatesMap,
  isExcludedFromMonthStats,
  isInvestmentPnlForMonthStats,
  loadExchangeRates,
  toTwd,
} from "#fn/mcp/projections";

export type YearCategoryAmount = {
  category_id: string;
  amount_twd: number;
};

export type YearMonthCashflow = {
  month: string;
  income_twd: number;
  expense_twd: number;
  net_twd: number;
  investment_pnl_twd: number;
  by_category: YearCategoryAmount[];
};

export type YearCashflowStats = {
  year: number;
  months: YearMonthCashflow[];
};

type YearTxRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number | null;
  category_id: string | null;
  category_name: string | null;
  group_name: string | null;
  dest_funding_id: string | null;
  kind: string | null;
  is_deleted: number;
};

export function yearDateRange(year: number): { start: string; end: string } {
  return {
    start: `${year}-01-01`,
    end: `${year + 1}-01-01`,
  };
}

function emptyMonth(month: string): YearMonthCashflow {
  return {
    month,
    income_twd: 0,
    expense_twd: 0,
    net_twd: 0,
    investment_pnl_twd: 0,
    by_category: [],
  };
}

/** Pure: bucket year rows into 12 months (Web projection rules). */
export function aggregateYearCashflow(
  year: number,
  rows: ReadonlyArray<YearTxRow>,
  rates: ExchangeRatesMap,
): YearCashflowStats {
  const months: YearMonthCashflow[] = [];
  const byMonth = new Map<
    string,
    {
      income: ReturnType<typeof currency>;
      expense: ReturnType<typeof currency>;
      investmentPnl: ReturnType<typeof currency>;
      byCat: Map<string, number>;
    }
  >();

  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    byMonth.set(key, {
      income: currency(0),
      expense: currency(0),
      investmentPnl: currency(0),
      byCat: new Map(),
    });
  }

  for (const tx of rows) {
    if (tx.is_deleted === 1) continue;
    if (tx.dest_funding_id != null) continue;
    const kind = tx.kind || "cash";
    if (kind === "buy" || kind === "sell") continue;
    if (isExcludedFromMonthStats(tx.category_name || "", tx.group_name)) {
      continue;
    }
    const monthKey = tx.date.slice(0, 7);
    const bucket = byMonth.get(monthKey);
    if (!bucket) continue;

    const amountTwd = toTwd(
      tx.amount,
      tx.currency || "TWD",
      rates,
      tx.exchange_rate,
    );
    if (isInvestmentPnlForMonthStats(kind, tx.group_name)) {
      bucket.investmentPnl = bucket.investmentPnl.add(amountTwd);
    } else if (amountTwd > 0) {
      bucket.income = bucket.income.add(amountTwd);
    } else if (amountTwd < 0) {
      bucket.expense = bucket.expense.add(Math.abs(amountTwd));
    }

    const catId = tx.category_id || "";
    if (catId) {
      bucket.byCat.set(
        catId,
        currency(bucket.byCat.get(catId) || 0).add(amountTwd).value,
      );
    }
  }

  for (let m = 1; m <= 12; m++) {
    const key = `${year}-${String(m).padStart(2, "0")}`;
    const bucket = byMonth.get(key);
    if (!bucket) {
      months.push(emptyMonth(key));
      continue;
    }
    const income_twd = bucket.income.value;
    const expense_twd = bucket.expense.value;
    months.push({
      month: key,
      income_twd,
      expense_twd,
      net_twd: currency(income_twd).subtract(expense_twd).value,
      investment_pnl_twd: bucket.investmentPnl.value,
      by_category: [...bucket.byCat.entries()].map(
        ([category_id, amount_twd]) => ({
          category_id,
          amount_twd,
        }),
      ),
    });
  }

  return { year, months };
}

export async function getYearCashflowStats(
  db: D1Database,
  userId: string,
  year: number,
  rates?: ExchangeRatesMap,
  allowedFundingIds?: readonly string[],
): Promise<YearCashflowStats> {
  const ratesMap = rates ?? (await loadExchangeRates(db));
  if (allowedFundingIds !== undefined && allowedFundingIds.length === 0) {
    return aggregateYearCashflow(year, [], ratesMap);
  }
  const { start, end } = yearDateRange(year);
  const binds: unknown[] = [userId, start, end];
  let fundingClause = "";
  if (allowedFundingIds !== undefined) {
    const placeholders = allowedFundingIds.map(() => "?").join(",");
    fundingClause = ` AND (t.source_funding_id IN (${placeholders}) OR t.dest_funding_id IN (${placeholders}))`;
    binds.push(...allowedFundingIds, ...allowedFundingIds);
  }
  const { results } = await db
    .prepare(
      `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
              t.category_id, t.dest_funding_id, t.kind, t.is_deleted,
              c.name AS category_name, g.name AS group_name
       FROM transactions t
       LEFT JOIN categories c
         ON c.user_id = t.user_id AND c.id = t.category_id
       LEFT JOIN category_groups g
         ON g.user_id = c.user_id AND g.id = c.group_id
       WHERE t.user_id = ? AND t.date >= ? AND t.date < ?${fundingClause}`,
    )
    .bind(...binds)
    .all<YearTxRow>();

  return aggregateYearCashflow(year, results || [], ratesMap);
}
