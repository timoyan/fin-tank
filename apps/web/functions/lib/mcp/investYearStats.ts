/**
 * Personal invest year stats from D1 (month-report investment tab; sync unchanged).
 */
import currency from "currency.js";
import {
  type ExchangeRatesMap,
  loadExchangeRates,
  toTwd,
} from "#fn/mcp/projections";
import { yearDateRange } from "#fn/mcp/yearStats";

export type InvestBuySpendRow = {
  instrument_id: string;
  label: string;
  /** Backward-compatible alias of `month_buy_twd` (positive TWD buy spend). */
  month_spend_twd: Record<string, number>;
  /** Positive TWD buy spend per `YYYY-MM`. */
  month_buy_twd: Record<string, number>;
  /** Positive TWD sell proceeds per `YYYY-MM`. */
  month_sell_twd: Record<string, number>;
  /** Net TWD invested (`buy - sell`) per `YYYY-MM`. */
  month_net_twd: Record<string, number>;
};

export type InvestYearStats = {
  year: number;
  instruments: InvestBuySpendRow[];
  /** Backward-compatible buy-only positive native totals per currency. */
  totals_by_currency: Record<string, Record<string, number>>;
  /** Positive native sell proceeds totals per currency. */
  sell_totals_by_currency: Record<string, Record<string, number>>;
  /** Net native invested (`buy - sell`) totals per currency. */
  net_totals_by_currency: Record<string, Record<string, number>>;
};

type InvestTxRow = {
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number | null;
  kind: string | null;
  is_deleted: number;
  position_id: string | null;
  instrument_id: string | null;
  instrument_symbol: string | null;
  instrument_name: string | null;
  position_deleted: number | null;
  instrument_deleted: number | null;
};

/** Same display rules as Web `formatInstrumentLabel`. */
export function formatInvestInstrumentLabel(
  symbol: string | null | undefined,
  name: string | null | undefined,
  separator = " ",
): string {
  const s = (symbol ?? "").trim();
  const n = (name ?? "").trim();
  if (!s) return n;
  if (!n) return s;
  if (s === n) return n;
  if (n.includes(s)) return n;
  if (s.includes(n)) return s;
  return `${s}${separator}${n}`;
}

/** Pure: buy/sell/net by instrument (TWD) + buy/sell/net native totals per currency. */
export function aggregateInvestYearStats(
  year: number,
  rows: ReadonlyArray<InvestTxRow>,
  rates: ExchangeRatesMap,
): InvestYearStats {
  const byInstrument = new Map<
    string,
    {
      label: string;
      buys: Record<string, number>;
      sells: Record<string, number>;
      months: Set<string>;
    }
  >();
  const buyTotals: Record<string, Record<string, number>> = {};
  const sellTotals: Record<string, Record<string, number>> = {};
  const currencyMonths = new Map<string, Set<string>>();

  for (const tx of rows) {
    if (tx.is_deleted === 1) continue;
    const kind = tx.kind || "cash";
    if (kind !== "buy" && kind !== "sell") continue;
    const monthKey = tx.date.slice(0, 7);
    if (!monthKey.startsWith(String(year))) continue;
    if (!tx.position_id || !tx.instrument_id) continue;
    if (tx.position_deleted === 1 || tx.instrument_deleted === 1) continue;

    const ccy = tx.currency || "TWD";
    const native = Math.abs(Number(tx.amount) || 0);
    if (native === 0) continue;

    let ccyMonthSet = currencyMonths.get(ccy);
    if (!ccyMonthSet) {
      ccyMonthSet = new Set();
      currencyMonths.set(ccy, ccyMonthSet);
    }
    ccyMonthSet.add(monthKey);

    if (kind === "buy") {
      if (!buyTotals[ccy]) buyTotals[ccy] = {};
      buyTotals[ccy][monthKey] = currency(buyTotals[ccy][monthKey] || 0).add(
        native,
      ).value;
    } else {
      if (!sellTotals[ccy]) sellTotals[ccy] = {};
      sellTotals[ccy][monthKey] = currency(sellTotals[ccy][monthKey] || 0).add(
        native,
      ).value;
    }

    const twd = Math.abs(toTwd(tx.amount, ccy, rates, tx.exchange_rate));
    let row = byInstrument.get(tx.instrument_id);
    if (!row) {
      row = {
        label: formatInvestInstrumentLabel(
          tx.instrument_symbol,
          tx.instrument_name,
        ),
        buys: {},
        sells: {},
        months: new Set(),
      };
      byInstrument.set(tx.instrument_id, row);
    }
    row.months.add(monthKey);
    if (kind === "buy") {
      row.buys[monthKey] = currency(row.buys[monthKey] || 0).add(twd).value;
    } else {
      row.sells[monthKey] = currency(row.sells[monthKey] || 0).add(twd).value;
    }
  }

  const netTotals: Record<string, Record<string, number>> = {};
  for (const [ccy, monthSet] of currencyMonths) {
    netTotals[ccy] = {};
    for (const m of monthSet) {
      const b = buyTotals[ccy]?.[m] || 0;
      const s = sellTotals[ccy]?.[m] || 0;
      netTotals[ccy][m] = currency(b).subtract(s).value;
    }
  }

  const instruments: InvestBuySpendRow[] = [];
  for (const [instrument_id, row] of byInstrument) {
    const hasActivity =
      Object.values(row.buys).some((v) => v > 0) ||
      Object.values(row.sells).some((v) => v > 0);
    if (!hasActivity) continue;
    const net: Record<string, number> = {};
    for (const m of row.months) {
      const b = row.buys[m] || 0;
      const s = row.sells[m] || 0;
      net[m] = currency(b).subtract(s).value;
    }
    instruments.push({
      instrument_id,
      label: row.label,
      month_spend_twd: { ...row.buys },
      month_buy_twd: { ...row.buys },
      month_sell_twd: { ...row.sells },
      month_net_twd: net,
    });
  }
  instruments.sort((a, b) => a.label.localeCompare(b.label, "zh-Hant"));

  return {
    year,
    instruments,
    totals_by_currency: buyTotals,
    sell_totals_by_currency: sellTotals,
    net_totals_by_currency: netTotals,
  };
}

export async function getInvestYearStats(
  db: D1Database,
  userId: string,
  year: number,
  rates?: ExchangeRatesMap,
  allowedFundingIds?: readonly string[],
): Promise<InvestYearStats> {
  const ratesMap = rates ?? (await loadExchangeRates(db));
  if (allowedFundingIds !== undefined && allowedFundingIds.length === 0) {
    return aggregateInvestYearStats(year, [], ratesMap);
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
      `SELECT t.date, t.amount, t.currency, t.exchange_rate, t.kind, t.is_deleted,
              t.position_id,
              p.instrument_id AS instrument_id,
              p.is_deleted AS position_deleted,
              i.symbol AS instrument_symbol,
              i.name AS instrument_name,
              i.is_deleted AS instrument_deleted
       FROM transactions t
       LEFT JOIN positions p
         ON p.user_id = t.user_id AND p.id = t.position_id
       LEFT JOIN instruments i
         ON i.user_id = p.user_id AND i.id = p.instrument_id
       WHERE t.user_id = ?
         AND t.date >= ? AND t.date < ?
         AND t.kind IN ('buy', 'sell')${fundingClause}`,
    )
    .bind(...binds)
    .all<InvestTxRow>();

  return aggregateInvestYearStats(year, results || [], ratesMap);
}
