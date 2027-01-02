import {
  isAllowedDataSourceProviderForInstrument,
  normalizeDataSourceCode,
} from "@/shared/model/finance/fundNavSync";
import { toTWD } from "@/shared/model/finance/projections";
import type {
  PortfolioAssetClass,
  PortfolioBookHoldingsSummary,
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookPositionView,
  PortfolioBookTrade,
  PortfolioBookTradeKind,
  PortfolioCapitalEvent,
} from "@/shared/model/finance/types";

const EPSILON = 1e-9;

function normalizeAssetClass(raw: unknown): PortfolioAssetClass {
  if (raw === "etf" || raw === "fund") return raw;
  return "stock";
}

function normalizeCurrency(raw: unknown): "TWD" | "USD" {
  return raw === "USD" ? "USD" : "TWD";
}

function normalizeTradeKind(raw: unknown): PortfolioBookTradeKind {
  if (raw === "sell" || raw === "dividend") return raw;
  return "buy";
}

export function portfolioPositionIdForInstrument(instrumentId: string): string {
  return `ppos-${instrumentId}`;
}

export function normalizePortfolioSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export function normalizePortfolioInstrument(
  raw: Partial<PortfolioBookInstrument> & Record<string, unknown>,
): PortfolioBookInstrument {
  const currency = normalizeCurrency(raw.currency);
  const assetClass = normalizeAssetClass(raw.asset_class);
  const rawProvider =
    typeof raw.data_source_provider === "string" &&
    raw.data_source_provider.trim()
      ? raw.data_source_provider.trim()
      : null;
  const rawCode =
    typeof raw.data_source_code === "string" && raw.data_source_code.trim()
      ? raw.data_source_code.trim()
      : null;

  let provider: string | null = null;
  let code: string | null = null;
  if (
    rawProvider &&
    rawCode &&
    isAllowedDataSourceProviderForInstrument(
      { asset_class: assetClass, currency },
      rawProvider,
    )
  ) {
    provider = rawProvider;
    code = normalizeDataSourceCode(rawProvider, rawCode);
  }

  const lastSynced =
    provider &&
    typeof raw.last_synced_nav_date === "string" &&
    raw.last_synced_nav_date.trim()
      ? raw.last_synced_nav_date.trim()
      : null;

  const lastPrice = Number(raw.last_price);
  const lastPriceAt = Number(raw.last_price_at);
  const updatedAt = Number(raw.updated_at);

  return {
    id: String(raw.id ?? ""),
    book_id: String(raw.book_id ?? ""),
    symbol: normalizePortfolioSymbol(String(raw.symbol ?? "")),
    name: String(raw.name ?? "").trim(),
    currency,
    asset_class: assetClass,
    last_price: Number.isFinite(lastPrice) && lastPrice >= 0 ? lastPrice : 0,
    last_price_at:
      Number.isFinite(lastPriceAt) && lastPriceAt >= 0 ? lastPriceAt : 0,
    data_source_provider: provider,
    data_source_code: code,
    last_synced_nav_date: lastSynced,
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizePortfolioPosition(
  raw: Partial<PortfolioBookPosition> & Record<string, unknown>,
): PortfolioBookPosition {
  const quantity = Number(raw.quantity);
  const costBasis = Number(raw.cost_basis);
  const updatedAt = Number(raw.updated_at);
  const instrumentId = String(raw.instrument_id ?? "");
  return {
    id:
      typeof raw.id === "string" && raw.id
        ? raw.id
        : portfolioPositionIdForInstrument(instrumentId),
    book_id: String(raw.book_id ?? ""),
    instrument_id: instrumentId,
    quantity: Number.isFinite(quantity) && quantity > EPSILON ? quantity : 0,
    cost_basis:
      Number.isFinite(costBasis) && costBasis > EPSILON ? costBasis : 0,
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizePortfolioTrade(
  raw: Partial<PortfolioBookTrade> & Record<string, unknown>,
): PortfolioBookTrade {
  const kind = normalizeTradeKind(raw.kind);
  const quantity = Number(raw.quantity);
  const unitPrice = Number(raw.unit_price);
  const amount = Number(raw.amount);
  const fee = Number(raw.fee);
  const realized =
    raw.realized_pnl === null || raw.realized_pnl === undefined
      ? null
      : Number(raw.realized_pnl);
  const updatedAt = Number(raw.updated_at);

  return {
    id: String(raw.id ?? ""),
    book_id: String(raw.book_id ?? ""),
    instrument_id: String(raw.instrument_id ?? ""),
    kind,
    date: String(raw.date ?? ""),
    quantity:
      kind === "dividend"
        ? 0
        : Number.isFinite(quantity) && quantity >= 0
          ? quantity
          : 0,
    unit_price:
      kind === "dividend"
        ? 0
        : Number.isFinite(unitPrice) && unitPrice >= 0
          ? unitPrice
          : 0,
    amount: Number.isFinite(amount) ? amount : 0,
    fee: Number.isFinite(fee) && fee >= 0 ? fee : 0,
    realized_pnl:
      kind === "sell" && realized !== null && Number.isFinite(realized)
        ? realized
        : null,
    currency: normalizeCurrency(raw.currency),
    note:
      typeof raw.note === "string" && raw.note.trim() ? raw.note.trim() : null,
    created_by:
      typeof raw.created_by === "string" && raw.created_by
        ? raw.created_by
        : null,
    updated_at: Number.isFinite(updatedAt) ? updatedAt : 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export type ReplayPortfolioBookTradesResult =
  | {
      ok: true;
      quantity: number;
      costBasis: number;
      realizedByTradeId: Map<string, number>;
      replayedTrades: PortfolioBookTrade[];
    }
  | {
      ok: false;
      reason: "oversell";
      tradeId: string;
      date: string;
      available: number;
      requested: number;
    };

const TRADE_KIND_ORDER: Record<PortfolioBookTradeKind, number> = {
  buy: 0,
  sell: 1,
  dividend: 2,
};

/**
 * Chronological moving-average replay for a single shared-book instrument.
 * Rejects any sequence that causes a negative holding quantity at any step.
 */
export function replayPortfolioBookTrades(
  trades: readonly PortfolioBookTrade[],
): ReplayPortfolioBookTradesResult {
  const active = trades
    .filter((t) => t.is_deleted !== 1)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const ka = TRADE_KIND_ORDER[a.kind] ?? 0;
      const kb = TRADE_KIND_ORDER[b.kind] ?? 0;
      if (ka !== kb) return ka - kb;
      if (a.updated_at !== b.updated_at) return a.updated_at - b.updated_at;
      return a.id.localeCompare(b.id);
    });

  let qty = 0;
  let costBasis = 0;
  const realizedByTradeId = new Map<string, number>();
  const replayedTrades: PortfolioBookTrade[] = [];

  for (const t of active) {
    if (t.kind === "buy") {
      const fee = Math.max(0, t.fee || 0);
      const gross = t.quantity * t.unit_price;
      qty += t.quantity;
      costBasis += gross + fee;
      replayedTrades.push({
        ...t,
        amount: gross,
        realized_pnl: null,
      });
    } else if (t.kind === "sell") {
      if (t.quantity > qty + EPSILON) {
        return {
          ok: false,
          reason: "oversell",
          tradeId: t.id,
          date: t.date,
          available: qty,
          requested: t.quantity,
        };
      }
      const fee = Math.max(0, t.fee || 0);
      const avgCost = qty > EPSILON ? costBasis / qty : 0;
      const soldCost = avgCost * t.quantity;
      const gross = t.quantity * t.unit_price;
      const proceeds = gross - fee;
      const realizedPnl = proceeds - soldCost;
      qty -= t.quantity;
      costBasis -= soldCost;
      if (qty <= EPSILON) {
        qty = 0;
        costBasis = 0;
      } else if (costBasis < 0 && Math.abs(costBasis) <= EPSILON) {
        costBasis = 0;
      }
      realizedByTradeId.set(t.id, realizedPnl);
      replayedTrades.push({
        ...t,
        amount: gross,
        realized_pnl: realizedPnl,
      });
    } else {
      // dividend: qty & costBasis unchanged
      replayedTrades.push({
        ...t,
        quantity: 0,
        unit_price: 0,
        realized_pnl: null,
      });
    }
  }

  return {
    ok: true,
    quantity: qty,
    costBasis,
    realizedByTradeId,
    replayedTrades,
  };
}

/**
 * Convert an amount from `fromCurrency` to `toCurrency` using TWD-based rates.
 * `rates` maps currency code -> units per 1 TWD (e.g. USD ≈ 0.0307).
 */
export function convertBetweenBookCurrencies(
  amount: number,
  fromCurrency: "TWD" | "USD",
  toCurrency: "TWD" | "USD",
  rates: Record<string, number>,
): number {
  if (fromCurrency === toCurrency) return amount;
  const twd = toTWD(amount, fromCurrency, rates);
  if (toCurrency === "TWD") return twd;
  const targetRate = rates[toCurrency];
  if (!targetRate || targetRate === 0) return twd;
  return twd * targetRate;
}

export function getBookPositionViews(opts: {
  bookId: string;
  bookCurrency: "TWD" | "USD";
  instruments: readonly PortfolioBookInstrument[];
  positions: readonly PortfolioBookPosition[];
  trades: readonly PortfolioBookTrade[];
  rates: Record<string, number>;
}): PortfolioBookPositionView[] {
  const { bookId, bookCurrency, instruments, positions, trades, rates } = opts;

  const posByInstr = new Map<string, PortfolioBookPosition>();
  for (const p of positions) {
    if (p.book_id !== bookId || p.is_deleted === 1) continue;
    posByInstr.set(p.instrument_id, p);
  }

  const realizedByInstr = new Map<string, number>();
  const dividendByInstr = new Map<string, number>();
  for (const t of trades) {
    if (t.book_id !== bookId || t.is_deleted === 1) continue;
    if (t.kind === "sell" && typeof t.realized_pnl === "number") {
      realizedByInstr.set(
        t.instrument_id,
        (realizedByInstr.get(t.instrument_id) ?? 0) + t.realized_pnl,
      );
    } else if (t.kind === "dividend") {
      dividendByInstr.set(
        t.instrument_id,
        (dividendByInstr.get(t.instrument_id) ?? 0) + t.amount,
      );
    }
  }

  const activeInstruments = instruments
    .filter((i) => i.book_id === bookId && i.is_deleted !== 1)
    .slice()
    .sort((a, b) => a.symbol.localeCompare(b.symbol));

  return activeInstruments.map((instrument) => {
    const position = posByInstr.get(instrument.id) ?? null;
    const quantity =
      position && position.quantity > EPSILON ? position.quantity : 0;
    const costBasis =
      position && position.cost_basis > EPSILON ? position.cost_basis : 0;
    const avgCost = quantity > EPSILON ? costBasis / quantity : 0;
    const marketValue = quantity * (instrument.last_price || 0);
    const unrealizedPnl = marketValue - costBasis;
    const unrealizedPct =
      costBasis > EPSILON ? (unrealizedPnl / costBasis) * 100 : null;

    return {
      instrument,
      position,
      quantity,
      costBasis,
      avgCost,
      marketValue,
      unrealizedPnl,
      unrealizedPct,
      realizedPnlTotal: realizedByInstr.get(instrument.id) ?? 0,
      dividendTotal: dividendByInstr.get(instrument.id) ?? 0,
      marketValueBookCcy: convertBetweenBookCurrencies(
        marketValue,
        instrument.currency,
        bookCurrency,
        rates,
      ),
      costBasisBookCcy: convertBetweenBookCurrencies(
        costBasis,
        instrument.currency,
        bookCurrency,
        rates,
      ),
      unrealizedPnlBookCcy: convertBetweenBookCurrencies(
        unrealizedPnl,
        instrument.currency,
        bookCurrency,
        rates,
      ),
    };
  });
}

export function getBookHoldingsSummary(opts: {
  bookId: string;
  bookCurrency: "TWD" | "USD";
  views: readonly PortfolioBookPositionView[];
  capitalEvents: readonly PortfolioCapitalEvent[];
  rates: Record<string, number>;
}): PortfolioBookHoldingsSummary {
  const { bookId, bookCurrency, views, capitalEvents, rates } = opts;

  let totalMarketValue = 0;
  let totalCostBasis = 0;
  let totalRealizedPnl = 0;
  let totalDividends = 0;

  for (const v of views) {
    totalMarketValue += v.marketValueBookCcy;
    totalCostBasis += v.costBasisBookCcy;
    totalRealizedPnl += convertBetweenBookCurrencies(
      v.realizedPnlTotal,
      v.instrument.currency,
      bookCurrency,
      rates,
    );
    totalDividends += convertBetweenBookCurrencies(
      v.dividendTotal,
      v.instrument.currency,
      bookCurrency,
      rates,
    );
  }

  const totalUnrealizedPnl = totalMarketValue - totalCostBasis;
  const totalUnrealizedPct =
    totalCostBasis > EPSILON
      ? (totalUnrealizedPnl / totalCostBasis) * 100
      : null;

  let netCapitalInBookCcy = 0;
  for (const ev of capitalEvents) {
    if (ev.book_id !== bookId || ev.is_deleted === 1) continue;
    const evCcy = ev.currency === "USD" ? "USD" : "TWD";
    const amt = convertBetweenBookCurrencies(
      ev.amount,
      evCcy,
      bookCurrency,
      rates,
    );
    if (ev.kind === "contribute") {
      netCapitalInBookCcy += amt;
    } else if (ev.kind === "withdraw") {
      netCapitalInBookCcy -= amt;
    }
  }

  const uninvestedCashRef = netCapitalInBookCcy - totalCostBasis;

  return {
    bookCurrency,
    totalMarketValue,
    totalCostBasis,
    totalUnrealizedPnl,
    totalUnrealizedPct,
    totalRealizedPnl,
    totalDividends,
    netCapitalInBookCcy,
    uninvestedCashRef,
  };
}

export function findDuplicateBookInstrument(
  instruments: readonly PortfolioBookInstrument[],
  bookId: string,
  symbol: string,
  currency: "TWD" | "USD",
  excludeId?: string,
): PortfolioBookInstrument | undefined {
  const norm = normalizePortfolioSymbol(symbol);
  return instruments.find(
    (i) =>
      i.book_id === bookId &&
      i.is_deleted !== 1 &&
      i.id !== excludeId &&
      normalizePortfolioSymbol(i.symbol) === norm &&
      i.currency === currency,
  );
}
