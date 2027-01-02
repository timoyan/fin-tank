/**
 * MCP reads for shared portfolio books.
 */
import { authorize, type OAuthGrantPrincipal } from "#fn/authz";
import { toolError } from "#fn/mcp/errors";
import { resolvePortfolioBookAccess } from "#fn/mcp/portfolioBookAccess";
import { loadExchangeRates, toTwd } from "#fn/mcp/projections";
import type { McpToolResult } from "#fn/mcp/types";
import type { PortfolioRole } from "#fn/portfolioBooks";
import {
  listSharedCapitalEvents,
  listSharedPortfolioHoldings,
  type SharedCapitalEvent,
  type SharedPortfolioHoldings,
  type SharedPortfolioInstrument,
} from "#fn/sharedReads";

const HOLDINGS_LIST_MAX = 50;
const TRADES_DEFAULT_LIMIT = 50;
const TRADES_MAX_LIMIT = 200;

export type McpPortfolioBookListItem = {
  id: string;
  name: string;
  currency: string;
  status: string;
  role: PortfolioRole;
  sharing_paused: boolean;
  total_equity_native: number;
  my_equity_native: number;
  my_share_pct: number | null;
  updated_at: number;
};

export type McpPortfolioBookHoldingItem = {
  instrument_id: string;
  symbol: string;
  name: string;
  asset_class: string;
  currency: string;
  quantity: number;
  last_price: number;
  market_value: number;
  cost_basis: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number | null;
  realized_pnl: number;
  dividends: number;
};

export type McpPortfolioBookHoldingsData = {
  book_id: string;
  book_name: string;
  currency: "TWD" | "USD";
  asset_class_filter: "stock" | "etf" | "fund" | null;
  total_market_value: number;
  total_cost_basis: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number | null;
  realized_pnl: number;
  total_dividends: number;
  uninvested_cash_ref: number;
  holding_count: number;
  truncated: boolean;
  holdings: McpPortfolioBookHoldingItem[];
};

export type McpPortfolioBookTradeItem = {
  id: string;
  instrument_id: string;
  symbol: string | null;
  instrument_name: string | null;
  type: string;
  trade_date: string;
  quantity: number;
  unit_price: number;
  amount: number;
  fee: number;
  realized_pnl: number | null;
  currency: string;
  note: string | null;
};

export type McpPortfolioBookTradesData = {
  book_id: string;
  currency: "TWD" | "USD";
  count: number;
  truncated: boolean;
  trades: McpPortfolioBookTradeItem[];
};

type BookListRow = {
  id: string;
  name: string;
  currency: string;
  status: string | null;
  sharing_paused: number | null;
  allow_mcp_access: number | null;
  owner_user_id: string;
  member_role: string | null;
  updated_at: number;
};

function bookCurrency(raw: string): "TWD" | "USD" {
  return raw === "USD" ? "USD" : "TWD";
}

function convertBookCcy(
  amount: number,
  from: "TWD" | "USD",
  to: "TWD" | "USD",
  rates: Record<string, number>,
): number {
  if (from === to) return amount;
  const twd = toTwd(amount, from, rates);
  if (to === "TWD") return twd;
  const rate = rates[to];
  return rate && rate !== 0 ? twd * rate : twd;
}

function memberEquityNative(
  events: readonly SharedCapitalEvent[],
  bookId: string,
  memberUserId: string,
  bookCcy: "TWD" | "USD",
  rates: Record<string, number>,
): number {
  let equity = 0;
  for (const ev of events) {
    if (ev.is_deleted === 1 || ev.book_id !== bookId) continue;
    if (ev.member_user_id !== memberUserId) continue;
    const evCcy = bookCurrency(ev.currency);
    const amt = convertBookCcy(ev.amount, evCcy, bookCcy, rates);
    if (ev.kind === "contribute") equity += amt;
    else if (ev.kind === "withdraw") equity -= amt;
    else if (ev.kind === "pnl") equity += amt;
  }
  return equity;
}

function totalBookEquityNative(
  events: readonly SharedCapitalEvent[],
  bookId: string,
  bookCcy: "TWD" | "USD",
  rates: Record<string, number>,
): number {
  let total = 0;
  for (const ev of events) {
    if (ev.is_deleted === 1 || ev.book_id !== bookId) continue;
    if (!ev.member_user_id && !ev.participant_id) continue;
    const evCcy = bookCurrency(ev.currency);
    const amt = convertBookCcy(ev.amount, evCcy, bookCcy, rates);
    if (ev.kind === "contribute") total += amt;
    else if (ev.kind === "withdraw") total -= amt;
    else if (ev.kind === "pnl") total += amt;
  }
  return total;
}

function asPortfolioRole(
  role: string | null,
  isOwner: boolean,
): PortfolioRole | null {
  if (role === "owner" || role === "editor" || role === "viewer") return role;
  if (isOwner) return "owner";
  return null;
}

export async function listPortfolioBooks(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
): Promise<McpToolResult<McpPortfolioBookListItem[]>> {
  const userId =
    typeof userIdOrPrincipal === "string"
      ? userIdOrPrincipal
      : userIdOrPrincipal.userId;

  const { results } = await db
    .prepare(
      `SELECT b.id AS id, b.name AS name, b.currency AS currency, b.status AS status,
              b.sharing_paused AS sharing_paused, b.allow_mcp_access AS allow_mcp_access,
              b.user_id AS owner_user_id, b.updated_at AS updated_at,
              m.role AS member_role
         FROM portfolio_books b
         LEFT JOIN portfolio_members m
           ON m.book_id = b.id AND m.user_id = ?
        WHERE b.is_deleted = 0
          AND (b.user_id = ? OR m.user_id IS NOT NULL)
        ORDER BY b.updated_at DESC, b.id`,
    )
    .bind(userId, userId)
    .all<BookListRow>();

  const rates = await loadExchangeRates(db);
  const books: McpPortfolioBookListItem[] = [];

  for (const row of results ?? []) {
    const isOwner = row.owner_user_id === userId;
    const role = asPortfolioRole(row.member_role, isOwner);
    if (!role) continue;
    if (typeof userIdOrPrincipal !== "string") {
      const decision = authorize(userIdOrPrincipal, "portfolio.read", {
        kind: "shared_container",
        containerKind: "portfolio_book",
        containerId: row.id,
        role,
        status: row.status,
        sharingPaused: row.sharing_paused,
        allowExternalAgent: row.allow_mcp_access !== 0,
      });
      if (!decision.allow) continue;
    }

    const events = await listSharedCapitalEvents(db, row.id);
    const ccy = bookCurrency(row.currency);
    const total_equity_native = totalBookEquityNative(
      events,
      row.id,
      ccy,
      rates,
    );
    const my_equity_native = memberEquityNative(
      events,
      row.id,
      userId,
      ccy,
      rates,
    );
    const my_share_pct =
      total_equity_native > 0
        ? Math.round((my_equity_native / total_equity_native) * 10000) / 100
        : null;

    books.push({
      id: row.id,
      name: row.name,
      currency: ccy,
      status: row.status === "closed" ? "closed" : "open",
      role,
      sharing_paused: row.sharing_paused === 1,
      total_equity_native,
      my_equity_native,
      my_share_pct,
      updated_at: row.updated_at,
    });
  }

  return { ok: true, data: books };
}

function buildHoldingsSummary(
  bookId: string,
  bookCcy: "TWD" | "USD",
  holdings: SharedPortfolioHoldings,
  capitalEvents: SharedCapitalEvent[],
  rates: Record<string, number>,
  assetClassFilter?: "stock" | "etf" | "fund",
) {
  const instruments = holdings.instruments.filter(
    (i) => i.book_id === bookId && i.is_deleted !== 1,
  );
  const positions = holdings.positions.filter(
    (p) => p.book_id === bookId && p.is_deleted !== 1,
  );
  const trades = holdings.trades.filter(
    (t) => t.book_id === bookId && t.is_deleted !== 1,
  );

  const posByInstr = new Map<string, (typeof positions)[number]>();
  for (const p of positions) posByInstr.set(p.instrument_id, p);

  const realizedByInstr = new Map<string, number>();
  const dividendByInstr = new Map<string, number>();
  for (const t of trades) {
    if (t.kind === "sell" && t.realized_pnl != null) {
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

  const allInstruments = instruments
    .slice()
    .sort((a, b) => a.symbol.localeCompare(b.symbol));

  let allBookCostBasis = 0;
  for (const instrument of allInstruments) {
    const position = posByInstr.get(instrument.id);
    const costBasis = position?.cost_basis ?? 0;
    allBookCostBasis += convertBookCcy(
      costBasis,
      instrument.currency,
      bookCcy,
      rates,
    );
  }

  let activeInstruments = allInstruments;
  if (assetClassFilter) {
    activeInstruments = activeInstruments.filter(
      (i) => i.asset_class === assetClassFilter,
    );
  }

  const truncated = activeInstruments.length > HOLDINGS_LIST_MAX;

  const mapInstrumentToHolding = (instrument: (typeof instruments)[number]) => {
    const position = posByInstr.get(instrument.id);
    const quantity = position?.quantity ?? 0;
    const costBasis = position?.cost_basis ?? 0;
    const marketValue = quantity * (instrument.last_price || 0);
    const marketBook = convertBookCcy(
      marketValue,
      instrument.currency,
      bookCcy,
      rates,
    );
    const costBook = convertBookCcy(
      costBasis,
      instrument.currency,
      bookCcy,
      rates,
    );
    const unrealizedBook = marketBook - costBook;
    const realizedNative = realizedByInstr.get(instrument.id) ?? 0;
    const dividendNative = dividendByInstr.get(instrument.id) ?? 0;

    return {
      item: {
        instrument_id: instrument.id,
        symbol: instrument.symbol,
        name: instrument.name,
        asset_class: instrument.asset_class,
        currency: instrument.currency,
        quantity,
        last_price: instrument.last_price,
        market_value: marketBook,
        cost_basis: costBook,
        unrealized_pnl: unrealizedBook,
        unrealized_pnl_pct:
          costBook > 0
            ? Math.round((unrealizedBook / costBook) * 10000) / 100
            : null,
        realized_pnl: convertBookCcy(
          realizedNative,
          instrument.currency,
          bookCcy,
          rates,
        ),
        dividends: convertBookCcy(
          dividendNative,
          instrument.currency,
          bookCcy,
          rates,
        ),
      },
      marketBook,
      costBook,
      realizedBook: convertBookCcy(
        realizedNative,
        instrument.currency,
        bookCcy,
        rates,
      ),
      dividendBook: convertBookCcy(
        dividendNative,
        instrument.currency,
        bookCcy,
        rates,
      ),
    };
  };

  let totalMarket = 0;
  let totalCost = 0;
  let totalRealized = 0;
  let totalDividends = 0;
  const allHoldingItems: McpPortfolioBookHoldingItem[] = [];
  for (const instrument of activeInstruments) {
    const row = mapInstrumentToHolding(instrument);
    totalMarket += row.marketBook;
    totalCost += row.costBook;
    totalRealized += row.realizedBook;
    totalDividends += row.dividendBook;
    allHoldingItems.push(row.item);
  }
  const holdingItems = allHoldingItems.slice(0, HOLDINGS_LIST_MAX);

  const unrealized_pnl = totalMarket - totalCost;
  const unrealized_pnl_pct =
    totalCost > 0
      ? Math.round((unrealized_pnl / totalCost) * 10000) / 100
      : null;

  let netCapitalInBookCcy = 0;
  for (const ev of capitalEvents) {
    if (ev.is_deleted === 1 || ev.book_id !== bookId) continue;
    const evCcy = bookCurrency(ev.currency);
    const amt = convertBookCcy(ev.amount, evCcy, bookCcy, rates);
    if (ev.kind === "contribute") netCapitalInBookCcy += amt;
    else if (ev.kind === "withdraw") netCapitalInBookCcy -= amt;
  }
  const uninvested_cash_ref = netCapitalInBookCcy - allBookCostBasis;

  return {
    total_market_value: totalMarket,
    total_cost_basis: totalCost,
    unrealized_pnl,
    unrealized_pnl_pct,
    realized_pnl: totalRealized,
    total_dividends: totalDividends,
    uninvested_cash_ref,
    holding_count: activeInstruments.length,
    truncated,
    holdings: holdingItems,
  };
}

export async function getPortfolioBookHoldings(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  bookId: string,
  assetClass?: "stock" | "etf" | "fund",
): Promise<McpToolResult<McpPortfolioBookHoldingsData>> {
  const access = await resolvePortfolioBookAccess(
    db,
    bookId,
    userIdOrPrincipal,
  );
  if (!access.ok) return access;
  const { book } = access.data;
  const bookCcy = bookCurrency(book.currency);
  const [holdings, capitalEvents, rates] = await Promise.all([
    listSharedPortfolioHoldings(db, book.id),
    listSharedCapitalEvents(db, book.id),
    loadExchangeRates(db),
  ]);
  const summary = buildHoldingsSummary(
    book.id,
    bookCcy,
    holdings,
    capitalEvents,
    rates,
    assetClass,
  );
  return {
    ok: true,
    data: {
      book_id: book.id,
      book_name: book.name,
      currency: bookCcy,
      asset_class_filter: assetClass ?? null,
      ...summary,
    },
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function clampPortfolioTradeLimit(raw: number | undefined): number {
  if (raw === undefined) return TRADES_DEFAULT_LIMIT;
  if (!Number.isInteger(raw) || raw < 1 || raw > TRADES_MAX_LIMIT) {
    return Number.NaN;
  }
  return raw;
}

export const PORTFOLIO_TRADES_LIMIT_ERROR = "limit 須為 1 到 200 的整數";

export async function listPortfolioBookTrades(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  bookId: string,
  filters: {
    instrument_id?: string;
    type?: "buy" | "sell" | "dividend";
    from?: string;
    to?: string;
    limit?: number;
  } = {},
): Promise<McpToolResult<McpPortfolioBookTradesData>> {
  const access = await resolvePortfolioBookAccess(
    db,
    bookId,
    userIdOrPrincipal,
  );
  if (!access.ok) return access;
  const { book } = access.data;
  const bookCcy = bookCurrency(book.currency);
  const limit = clampPortfolioTradeLimit(filters.limit);
  if (Number.isNaN(limit)) {
    return toolError("invalid_input", PORTFOLIO_TRADES_LIMIT_ERROR);
  }

  if (filters.from && !DATE_RE.test(filters.from)) {
    return toolError("invalid_input", "from 須為 YYYY-MM-DD");
  }
  if (filters.to && !DATE_RE.test(filters.to)) {
    return toolError("invalid_input", "to 須為 YYYY-MM-DD");
  }

  const holdings = await listSharedPortfolioHoldings(db, book.id);
  const instMap = new Map<string, SharedPortfolioInstrument>();
  for (const i of holdings.instruments) {
    if (i.is_deleted !== 1) instMap.set(i.id, i);
  }

  let trades = holdings.trades.filter((t) => t.is_deleted !== 1);
  if (filters.instrument_id?.trim()) {
    const id = filters.instrument_id.trim();
    trades = trades.filter((t) => t.instrument_id === id);
  }
  if (filters.type) {
    trades = trades.filter((t) => t.kind === filters.type);
  }
  const fromDate = filters.from;
  if (fromDate) {
    trades = trades.filter((t) => t.date >= fromDate);
  }
  const toDate = filters.to;
  if (toDate) {
    trades = trades.filter((t) => t.date <= toDate);
  }

  const truncated = trades.length > limit;
  const page = trades.slice(0, limit);

  const items = page.map((t) => {
    const inst = instMap.get(t.instrument_id);
    return {
      id: t.id,
      instrument_id: t.instrument_id,
      symbol: inst?.symbol ?? null,
      instrument_name: inst?.name ?? null,
      type: t.kind,
      trade_date: t.date,
      quantity: t.quantity,
      unit_price: t.unit_price,
      amount: t.amount,
      fee: t.fee,
      realized_pnl: t.realized_pnl,
      currency: t.currency,
      note: t.note,
    };
  });

  return {
    ok: true,
    data: {
      book_id: book.id,
      currency: bookCcy,
      count: items.length,
      truncated,
      trades: items,
    },
  };
}
