/** Read-only portfolio holdings and dividend year aggregators for chat reads. */
import currency from "currency.js";
import { getDividendYearStats } from "#fn/mcp/dividendYearStats";
import { loadExchangeRates, toTwd } from "#fn/mcp/projections";
import { listInstruments, listPositions } from "#fn/personalDomain";
import { sharedEquityForUser } from "#fn/sharedEquity";
import { roundMoney, roundOneDecimal, roundPct } from "./shared";

const MAX_HOLDINGS = 25;
const MAX_DIVIDEND_INSTRUMENTS = 15;

export interface PortfolioHoldingDigestItem {
  symbol: string;
  name: string;
  asset_class: string;
  currency: string;
  quantity: number;
  last_price: number;
  market_value_twd: number;
  cost_twd: number;
  unrealized_pnl_twd: number;
  return_pct: number;
}

export interface PortfolioHoldingsDigest {
  total_market_twd: number;
  total_cost_twd: number;
  total_unrealized_pnl_twd: number;
  total_return_pct: number;
  shared_books_equity_twd: number;
  holding_count: number;
  truncated: boolean;
  holdings: PortfolioHoldingDigestItem[];
}

export async function readPortfolioHoldings(
  db: D1Database,
  userId: string,
): Promise<PortfolioHoldingsDigest> {
  const rates = await loadExchangeRates(db);
  const [instruments, positions, sharedEquity] = await Promise.all([
    listInstruments(db, userId),
    listPositions(db, userId),
    sharedEquityForUser(db, userId, rates),
  ]);

  const instMap = new Map<string, (typeof instruments)[number]>();
  for (const inst of instruments) {
    if (inst.is_deleted === 1) continue;
    instMap.set(inst.id, inst);
  }

  type Acc = {
    symbol: string;
    name: string;
    asset_class: string;
    currency: string;
    last_price: number;
    quantity: number;
    cost_native: currency;
  };
  const agg = new Map<string, Acc>();
  for (const pos of positions) {
    if (pos.is_deleted === 1) continue;
    const inst = instMap.get(pos.instrument_id);
    if (!inst) continue;
    const qty = Number(pos.quantity) || 0;
    const cost = Number(pos.cost_basis) || 0;
    const prev = agg.get(inst.id);
    if (prev) {
      prev.quantity += qty;
      prev.cost_native = prev.cost_native.add(cost);
    } else {
      agg.set(inst.id, {
        symbol: inst.symbol,
        name: inst.name,
        asset_class: inst.asset_class || "stock",
        currency: inst.currency || "TWD",
        last_price: Number(inst.last_price) || 0,
        quantity: qty,
        cost_native: currency(cost),
      });
    }
  }

  let totalMarket = currency(0);
  let totalCost = currency(0);
  const allItems: PortfolioHoldingDigestItem[] = [];

  for (const acc of agg.values()) {
    const marketNative = currency(acc.quantity).multiply(acc.last_price).value;
    if (acc.quantity <= 0 && marketNative === 0) continue;

    const marketTwd = roundMoney(toTwd(marketNative, acc.currency, rates));
    const costTwd = roundMoney(
      toTwd(acc.cost_native.value, acc.currency, rates),
    );
    const unrealizedTwd = currency(marketTwd).subtract(costTwd).value;
    const returnPct =
      costTwd > 0 ? roundPct((unrealizedTwd / costTwd) * 100) : 0;

    totalMarket = totalMarket.add(marketTwd);
    totalCost = totalCost.add(costTwd);

    allItems.push({
      symbol: acc.symbol,
      name: acc.name,
      asset_class: acc.asset_class,
      currency: acc.currency,
      quantity: acc.quantity,
      last_price: acc.last_price,
      market_value_twd: marketTwd,
      cost_twd: costTwd,
      unrealized_pnl_twd: unrealizedTwd,
      return_pct: returnPct,
    });
  }

  allItems.sort((a, b) => {
    if (b.market_value_twd !== a.market_value_twd) {
      return b.market_value_twd - a.market_value_twd;
    }
    return a.symbol.localeCompare(b.symbol);
  });

  const totalMarketVal = totalMarket.value;
  const totalCostVal = totalCost.value;
  const totalPnlVal = currency(totalMarketVal).subtract(totalCostVal).value;
  const totalReturnPct =
    totalCostVal > 0 ? roundPct((totalPnlVal / totalCostVal) * 100) : 0;

  return {
    total_market_twd: totalMarketVal,
    total_cost_twd: totalCostVal,
    total_unrealized_pnl_twd: totalPnlVal,
    total_return_pct: totalReturnPct,
    shared_books_equity_twd: roundMoney(sharedEquity),
    holding_count: allItems.length,
    truncated: allItems.length > MAX_HOLDINGS,
    holdings: allItems.slice(0, MAX_HOLDINGS),
  };
}

export interface DividendYearDigest {
  year: number;
  total_twd: number;
  cash_twd: number;
  drip_twd: number;
  payout_count: number;
  cash_count: number;
  drip_count: number;
  by_month_twd: Record<string, number>;
  top_instruments: Array<{
    label: string;
    currency: string;
    total_twd: number;
    cash_twd: number;
    drip_twd: number;
    payout_count: number;
    share_percent: number;
  }>;
  instrument_count: number;
  truncated: boolean;
}

export async function readDividendYear(
  db: D1Database,
  userId: string,
  year: number,
): Promise<DividendYearDigest> {
  const stats = await getDividendYearStats(db, userId, year);
  const byMonth: Record<string, number> = {};
  const sortedMonths = Object.keys(stats.month_totals_twd).sort();
  for (const m of sortedMonths) {
    const val = roundMoney(stats.month_totals_twd[m] ?? 0);
    if (val > 0) {
      byMonth[m] = val;
    }
  }

  return {
    year: stats.year,
    total_twd: roundMoney(stats.total_twd),
    cash_twd: roundMoney(stats.cash_twd),
    drip_twd: roundMoney(stats.drip_twd),
    payout_count: stats.payout_count,
    cash_count: stats.cash_count,
    drip_count: stats.drip_count,
    by_month_twd: byMonth,
    top_instruments: stats.instruments
      .slice(0, MAX_DIVIDEND_INSTRUMENTS)
      .map((inst) => ({
        label: inst.label,
        currency: inst.currency,
        total_twd: roundMoney(inst.total_twd),
        cash_twd: roundMoney(inst.cash_twd),
        drip_twd: roundMoney(inst.drip_twd),
        payout_count: inst.payout_count,
        share_percent: roundOneDecimal(inst.share_percent),
      })),
    instrument_count: stats.instruments.length,
    truncated: stats.instruments.length > MAX_DIVIDEND_INSTRUMENTS,
  };
}
