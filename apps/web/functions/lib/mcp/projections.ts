/**
 * MCP personal snapshot + month stats (D1 only; never client-local state).
 */
import currency from "currency.js";
import { listFundingLocations, type McpFundingLocation } from "#fn/mcp/catalog";

export type ExchangeRatesMap = Record<string, number>;

/**
 * 將金額折合 TWD。
 * 匯率語意：外幣單位／1 TWD（與 `/api/rates` 相同；例 USD≈0.0307）。
 * 優先使用單筆鎖定的 exchange_rate；缺省或無效時退回全域 rates。
 */
export function toTwd(
  amount: number,
  fromCurrency: string,
  rates: ExchangeRatesMap,
  lockedRate?: number | null,
): number {
  if (fromCurrency === "TWD") return amount;
  const rate =
    lockedRate != null && lockedRate !== 0 ? lockedRate : rates[fromCurrency];
  if (!rate || rate === 0) return amount;
  return currency(amount).divide(rate).value;
}

/** Asia/Taipei 日曆日 YYYY-MM-DD */
export function todayTaipeiYmd(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

/** Asia/Taipei 月份 YYYY-MM */
export function currentTaipeiMonth(nowMs: number = Date.now()): string {
  return todayTaipeiYmd(nowMs).slice(0, 7);
}

/** 計算月份的 [月初, 次月初) 日期範圍，利於走 B-Tree 索引範圍掃描 */
export function monthDateRange(month: string): { start: string; end: string } {
  const parts = month.split("-");
  const y = Number.parseInt(parts[0], 10) || 1970;
  const m = Number.parseInt(parts[1], 10) || 1;
  const start = `${parts[0]}-${String(m).padStart(2, "0")}-01`;
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  const end = `${nextY}-${String(nextM).padStart(2, "0")}-01`;
  return { start, end };
}

export async function loadExchangeRates(
  db: D1Database,
): Promise<ExchangeRatesMap> {
  const row = await db
    .prepare("SELECT value FROM system_configs WHERE key = ?")
    .bind("exchange_rates")
    .first<{ value: string }>();
  if (!row?.value) return {};
  try {
    const parsed = JSON.parse(row.value) as {
      rates?: Record<string, number>;
    };
    return parsed.rates && typeof parsed.rates === "object" ? parsed.rates : {};
  } catch {
    return {};
  }
}

export type PersonalSnapshot = {
  net_worth_twd: number;
  month: string;
  month_income_twd: number;
  month_expense_twd: number;
  month_net_twd: number;
  recent_transactions: Array<{
    id: string;
    date: string;
    amount: number;
    category: string | null;
    funding: string | null;
  }>;
  /**
   * SC-006a: snapshot is computed only from D1 rows for this userId.
   * Client-local / unsynced data is never queried.
   */
  _source: "d1";
};

export type MonthStats = {
  month: string;
  income_twd: number;
  expense_twd: number;
  net_twd: number;
  investment_pnl_twd: number;
  by_category: Array<{
    category_id: string;
    category_name: string;
    amount_twd: number;
  }>;
  _source: "d1";
};

const SYSTEM_GROUP = "系統";
const INIT_CATEGORY = "初始化";
const INVESTMENT_GROUP = "投資";
const INVESTMENT_PNL_KINDS = new Set<string>(["dividend", "fee", "realized"]);

/** Pure: whether a category should be excluded from month stats. */
export function isExcludedFromMonthStats(
  categoryName: string,
  groupName: string | null | undefined,
): boolean {
  if (categoryName.trim() === INIT_CATEGORY) return true;
  return (groupName || "").trim() === SYSTEM_GROUP;
}

/**
 * Pure: whether a non-buy/sell transaction is investment P&L (dividend, fee,
 * realized gain/loss, or under the `投資` category group) rather than
 * operating income/expense.
 */
export function isInvestmentPnlForMonthStats(
  kind: string | null | undefined,
  groupName: string | null | undefined,
): boolean {
  const k = (kind || "cash").trim();
  if (INVESTMENT_PNL_KINDS.has(k)) return true;
  return (groupName || "").trim() === INVESTMENT_GROUP;
}

/** Pure net-worth from projected funding + personal positions (no loans / shared books). */
export function computeNetWorthTwd(
  funding: ReadonlyArray<
    Pick<
      McpFundingLocation,
      "balance_twd" | "balance_native" | "classification"
    >
  >,
  positionsMarketTwd: number,
): number {
  let tanks = currency(0);
  for (const f of funding) {
    if (f.classification !== "asset") continue;
    tanks = tanks.add(
      f.balance_twd != null ? f.balance_twd : f.balance_native || 0,
    );
  }
  return tanks.add(positionsMarketTwd).value;
}

type MonthTxRow = {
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

/** Pure month income/expense/net + investment_pnl_twd + by_category from already-joined rows. */
export function aggregateMonthStats(
  month: string,
  rows: ReadonlyArray<MonthTxRow>,
  rates: ExchangeRatesMap,
): Omit<MonthStats, "_source"> {
  let income = currency(0);
  let expense = currency(0);
  let investmentPnl = currency(0);
  const byCat = new Map<string, { name: string; amount: number }>();

  for (const tx of rows) {
    if (tx.is_deleted === 1) continue;
    if (tx.dest_funding_id != null) continue;
    const kind = tx.kind || "cash";
    if (kind === "buy" || kind === "sell") continue;
    if (!tx.date.startsWith(month)) continue;
    if (isExcludedFromMonthStats(tx.category_name || "", tx.group_name)) {
      continue;
    }

    const amountTwd = toTwd(
      tx.amount,
      tx.currency || "TWD",
      rates,
      tx.exchange_rate,
    );
    if (isInvestmentPnlForMonthStats(kind, tx.group_name)) {
      investmentPnl = investmentPnl.add(amountTwd);
    } else if (amountTwd > 0) {
      income = income.add(amountTwd);
    } else if (amountTwd < 0) {
      expense = expense.add(Math.abs(amountTwd));
    }

    const catId = tx.category_id || "_none";
    const prev = byCat.get(catId) || {
      name: tx.category_name || "",
      amount: 0,
    };
    prev.amount = currency(prev.amount).add(amountTwd).value;
    byCat.set(catId, prev);
  }

  const income_twd = income.value;
  const expense_twd = expense.value;
  return {
    month,
    income_twd,
    expense_twd,
    net_twd: currency(income_twd).subtract(expense_twd).value,
    investment_pnl_twd: investmentPnl.value,
    by_category: [...byCat.entries()].map(([category_id, v]) => ({
      category_id,
      category_name: v.name,
      amount_twd: v.amount,
    })),
  };
}

export async function personalPositionsMarketTwd(
  db: D1Database,
  userId: string,
  rates: ExchangeRatesMap,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT p.quantity AS quantity, i.last_price AS last_price, i.currency AS currency
       FROM positions p
       INNER JOIN instruments i
         ON i.user_id = p.user_id AND i.id = p.instrument_id AND i.is_deleted = 0
       WHERE p.user_id = ? AND p.is_deleted = 0`,
    )
    .bind(userId)
    .all<{ quantity: number; last_price: number; currency: string }>();

  let market = currency(0);
  for (const row of results || []) {
    const native = currency(row.quantity).multiply(row.last_price).value;
    market = market.add(toTwd(native, row.currency || "TWD", rates));
  }
  return market.value;
}

export async function getPersonalSnapshot(
  db: D1Database,
  userId: string,
  nowMs: number = Date.now(),
  allowedFundingIds?: readonly string[],
): Promise<PersonalSnapshot> {
  const rates = await loadExchangeRates(db);
  const month = currentTaipeiMonth(nowMs);

  const fundingConstrained = allowedFundingIds !== undefined;
  const recentPromise =
    fundingConstrained && allowedFundingIds.length === 0
      ? Promise.resolve({
          results: [] as Array<{
            id: string;
            date: string;
            amount: number;
            category_name: string | null;
            funding_name: string | null;
          }>,
        })
      : (() => {
          const binds: unknown[] = [userId];
          let fundingClause = "";
          if (fundingConstrained) {
            const placeholders = allowedFundingIds.map(() => "?").join(",");
            fundingClause = ` AND (t.source_funding_id IN (${placeholders}) OR t.dest_funding_id IN (${placeholders}))`;
            binds.push(...allowedFundingIds, ...allowedFundingIds);
          }
          return db
            .prepare(
              `SELECT t.id, t.date, t.amount,
                      c.name AS category_name,
                      f.name AS funding_name
               FROM transactions t
               LEFT JOIN categories c
                 ON c.user_id = t.user_id AND c.id = t.category_id
               LEFT JOIN funding_locations f
                 ON f.user_id = t.user_id AND f.id = t.source_funding_id
               WHERE t.user_id = ? AND t.is_deleted = 0${fundingClause}
               ORDER BY t.date DESC, t.updated_at DESC, t.id DESC
               LIMIT 10`,
            )
            .bind(...binds)
            .all<{
              id: string;
              date: string;
              amount: number;
              category_name: string | null;
              funding_name: string | null;
            }>();
        })();

  const [funding, positionsMarket, monthStats, { results: recent }] =
    await Promise.all([
      listFundingLocations(db, userId, rates, { allowedFundingIds }),
      fundingConstrained
        ? Promise.resolve(0)
        : personalPositionsMarketTwd(db, userId, rates),
      getMonthStats(db, userId, month, rates, allowedFundingIds),
      recentPromise,
    ]);

  // Explicitly do NOT query loans or portfolio_books / shared ledgers (SC / FR).
  const net_worth_twd = computeNetWorthTwd(funding, positionsMarket);

  return {
    net_worth_twd,
    month,
    month_income_twd: monthStats.income_twd,
    month_expense_twd: monthStats.expense_twd,
    month_net_twd: monthStats.net_twd,
    recent_transactions: (recent || []).map((r) => ({
      id: r.id,
      date: r.date,
      amount: r.amount,
      category: r.category_name,
      funding: r.funding_name,
    })),
    _source: "d1",
  };
}

export async function getMonthStats(
  db: D1Database,
  userId: string,
  month: string,
  rates?: ExchangeRatesMap,
  allowedFundingIds?: readonly string[],
): Promise<MonthStats> {
  const ratesMap = rates ?? (await loadExchangeRates(db));
  if (allowedFundingIds !== undefined && allowedFundingIds.length === 0) {
    return {
      ...aggregateMonthStats(month, [], ratesMap),
      _source: "d1",
    };
  }
  const { start, end } = monthDateRange(month);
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
    .all<MonthTxRow>();

  return {
    ...aggregateMonthStats(month, results || [], ratesMap),
    _source: "d1",
  };
}
