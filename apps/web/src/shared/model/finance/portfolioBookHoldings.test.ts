import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import {
  findDuplicateBookInstrument,
  getBookHoldingsSummary,
  getBookPositionViews,
  normalizePortfolioInstrument,
  normalizePortfolioPosition,
  normalizePortfolioTrade,
  replayPortfolioBookTrades,
} from "@/shared/model/finance/portfolioBookHoldings";
import type {
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookTrade,
  PortfolioCapitalEvent,
} from "@/shared/model/finance/types";
import { collectLocalChanges } from "@/shared/sync/runClientSync/collectChanges";
import { domainsFromOutboundChanges } from "@/shared/sync/syncInvalidate";

const RATES = { TWD: 1, USD: 0.03125 }; // 1 USD = 32 TWD

function makeInstr(
  overrides: Partial<PortfolioBookInstrument> = {},
): PortfolioBookInstrument {
  return {
    id: "pinstr-1",
    book_id: "book-1",
    symbol: "0050",
    name: "元大台灣50",
    currency: "TWD",
    asset_class: "etf",
    last_price: 200,
    last_price_at: 1000,
    data_source_provider: null,
    data_source_code: null,
    last_synced_nav_date: null,
    updated_at: 1000,
    is_deleted: 0,
    ...overrides,
  };
}

function makeTrade(
  overrides: Partial<PortfolioBookTrade> = {},
): PortfolioBookTrade {
  return {
    id: "t-1",
    book_id: "book-1",
    instrument_id: "pinstr-1",
    kind: "buy",
    date: "2027-01-01",
    quantity: 100,
    unit_price: 100,
    amount: 10000,
    fee: 0,
    realized_pnl: null,
    currency: "TWD",
    note: null,
    created_by: "u-1",
    updated_at: 1000,
    is_deleted: 0,
    ...overrides,
  };
}

describe("portfolioBookHoldings normalizers", () => {
  it("normalizes symbol casing and clears invalid/unpaired data sources", () => {
    const valid = normalizePortfolioInstrument({
      id: "i1",
      book_id: "b1",
      symbol: "  0050 ",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      data_source_provider: "tw_stock",
      data_source_code: " 0050 ",
      last_synced_nav_date: "2027-01-02",
    });
    expect(valid.symbol).toBe("0050");
    expect(valid.data_source_provider).toBe("tw_stock");
    expect(valid.data_source_code).toBe("0050");

    // Unpaired provider without code clears both
    const unpaired = normalizePortfolioInstrument({
      id: "i2",
      book_id: "b1",
      symbol: "aapl",
      name: "Apple",
      currency: "USD",
      asset_class: "stock",
      data_source_provider: "us_stock",
      data_source_code: null,
      last_synced_nav_date: "2027-01-02",
    });
    expect(unpaired.data_source_provider).toBeNull();
    expect(unpaired.data_source_code).toBeNull();
    expect(unpaired.last_synced_nav_date).toBeNull();

    // Mismatched provider (tw_stock for USD stock) clears both
    const mismatched = normalizePortfolioInstrument({
      id: "i3",
      book_id: "b1",
      symbol: "msft",
      name: "Microsoft",
      currency: "USD",
      asset_class: "stock",
      data_source_provider: "tw_stock",
      data_source_code: "MSFT",
    });
    expect(mismatched.data_source_provider).toBeNull();
    expect(mismatched.data_source_code).toBeNull();
  });

  it("normalizes position and dividend trades", () => {
    const pos = normalizePortfolioPosition({
      book_id: "b1",
      instrument_id: "i1",
      quantity: 1e-12,
      cost_basis: 0,
    });
    expect(pos.id).toBe("ppos-i1");
    expect(pos.quantity).toBe(0);

    const div = normalizePortfolioTrade({
      id: "d1",
      book_id: "b1",
      instrument_id: "i1",
      kind: "dividend",
      date: "2027-01-05",
      quantity: 5,
      unit_price: 10,
      amount: 500,
      realized_pnl: 99,
      currency: "USD",
    });
    expect(div.quantity).toBe(0);
    expect(div.unit_price).toBe(0);
    expect(div.amount).toBe(500);
    expect(div.realized_pnl).toBeNull();
  });
});

describe("replayPortfolioBookTrades", () => {
  it("computes moving-average cost basis and realized P&L across buys, partial sell, and dividend", () => {
    const trades: PortfolioBookTrade[] = [
      makeTrade({
        id: "t1",
        date: "2027-01-01",
        kind: "buy",
        quantity: 100,
        unit_price: 100,
        fee: 14,
        updated_at: 1,
      }),
      makeTrade({
        id: "t2",
        date: "2027-01-10",
        kind: "buy",
        quantity: 100,
        unit_price: 120,
        fee: 16,
        updated_at: 2,
      }),
      makeTrade({
        id: "t3",
        date: "2027-01-15",
        kind: "dividend",
        quantity: 0,
        unit_price: 0,
        amount: 300,
        fee: 0,
        updated_at: 3,
      }),
      makeTrade({
        id: "t4",
        date: "2027-01-20",
        kind: "sell",
        quantity: 50,
        unit_price: 150,
        fee: 20,
        updated_at: 4,
      }),
    ];

    const res = replayPortfolioBookTrades(trades);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Total cost before sell = 10014 + 12016 = 22030, qty = 200 -> avg = 110.15
    // Sold 50 -> soldCost = 5507.5, proceeds = 7500 - 20 = 7480 -> realized = 1972.5
    expect(res.quantity).toBeCloseTo(150, 8);
    expect(res.costBasis).toBeCloseTo(16522.5, 8);
    expect(res.realizedByTradeId.get("t4")).toBeCloseTo(1972.5, 8);
  });

  it("rejects oversell at any point in chronological order", () => {
    const trades: PortfolioBookTrade[] = [
      makeTrade({
        id: "t1",
        date: "2027-01-01",
        kind: "buy",
        quantity: 10,
        unit_price: 100,
        updated_at: 1,
      }),
      makeTrade({
        id: "t2",
        date: "2027-01-05",
        kind: "sell",
        quantity: 20,
        unit_price: 120,
        updated_at: 2,
      }),
      makeTrade({
        id: "t3",
        date: "2027-01-10",
        kind: "buy",
        quantity: 50,
        unit_price: 100,
        updated_at: 3,
      }),
    ];

    const res = replayPortfolioBookTrades(trades);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.reason).toBe("oversell");
    expect(res.tradeId).toBe("t2");
    expect(res.available).toBe(10);
    expect(res.requested).toBe(20);
  });

  it("retains zero quantity cleanly after full sell and ignores soft-deleted trades", () => {
    const trades: PortfolioBookTrade[] = [
      makeTrade({
        id: "t1",
        date: "2027-01-01",
        kind: "buy",
        quantity: 10,
        unit_price: 50,
        updated_at: 1,
      }),
      makeTrade({
        id: "t2",
        date: "2027-01-02",
        kind: "sell",
        quantity: 10,
        unit_price: 60,
        updated_at: 2,
      }),
      makeTrade({
        id: "t3",
        date: "2027-01-03",
        kind: "sell",
        quantity: 5,
        unit_price: 70,
        is_deleted: 1,
        updated_at: 3,
      }),
    ];

    const res = replayPortfolioBookTrades(trades);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.quantity).toBe(0);
    expect(res.costBasis).toBe(0);
    expect(res.realizedByTradeId.get("t2")).toBeCloseTo(100, 8);
  });
});

describe("getBookPositionViews & getBookHoldingsSummary", () => {
  it("converts multi-currency holdings to book base currency and computes uninvestedCashRef", () => {
    const instruments: PortfolioBookInstrument[] = [
      makeInstr({
        id: "tw-1",
        symbol: "0050",
        currency: "TWD",
        last_price: 200,
      }),
      makeInstr({
        id: "us-1",
        symbol: "AAPL",
        currency: "USD",
        asset_class: "stock",
        last_price: 150,
      }),
    ];
    const positions: PortfolioBookPosition[] = [
      {
        id: "ppos-tw-1",
        book_id: "book-1",
        instrument_id: "tw-1",
        quantity: 10,
        cost_basis: 1500,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "ppos-us-1",
        book_id: "book-1",
        instrument_id: "us-1",
        quantity: 2,
        cost_basis: 200, // 200 USD = 6400 TWD
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const capitalEvents: PortfolioCapitalEvent[] = [
      {
        id: "c1",
        book_id: "book-1",
        kind: "contribute",
        member_user_id: "u1",
        participant_id: null,
        amount: 20000,
        currency: "TWD",
        note: null,
        created_by: "u1",
        date: "2027-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "c2",
        book_id: "book-1",
        kind: "withdraw",
        member_user_id: "u1",
        participant_id: null,
        amount: 2000,
        currency: "TWD",
        note: null,
        created_by: "u1",
        date: "2027-01-02",
        updated_at: 2,
        is_deleted: 0,
      },
    ];

    const views = getBookPositionViews({
      bookId: "book-1",
      bookCurrency: "TWD",
      instruments,
      positions,
      trades: [],
      rates: RATES,
    });
    expect(views).toHaveLength(2);

    const summary = getBookHoldingsSummary({
      bookId: "book-1",
      bookCurrency: "TWD",
      views,
      capitalEvents,
      rates: RATES,
    });
    // TW MV = 2000, US MV = 300 USD = 9600 TWD -> Total MV = 11600
    // TW Cost = 1500, US Cost = 200 USD = 6400 TWD -> Total Cost = 7900
    // Net capital = 20000 - 2000 = 18000 -> uninvestedCashRef = 18000 - 7900 = 10100
    expect(summary.totalMarketValue).toBeCloseTo(11600, 6);
    expect(summary.totalCostBasis).toBeCloseTo(7900, 6);
    expect(summary.totalUnrealizedPnl).toBeCloseTo(3700, 6);
    expect(summary.netCapitalInBookCcy).toBeCloseTo(18000, 6);
    expect(summary.uninvestedCashRef).toBeCloseTo(10100, 6);
  });

  it("detects duplicate (symbol, currency) only within the same book", () => {
    const list = [
      makeInstr({
        id: "i1",
        book_id: "book-1",
        symbol: "0050",
        currency: "TWD",
      }),
      makeInstr({
        id: "i2",
        book_id: "book-2",
        symbol: "0050",
        currency: "TWD",
      }),
    ];
    expect(
      findDuplicateBookInstrument(list, "book-1", " 0050 ", "TWD")?.id,
    ).toBe("i1");
    expect(
      findDuplicateBookInstrument(list, "book-1", "0050", "TWD", "i1"),
    ).toBeUndefined();
    expect(
      findDuplicateBookInstrument(list, "book-1", "0050", "USD"),
    ).toBeUndefined();
  });

  it("replays buy before sell on the same date even when buy updated_at is later", () => {
    const trades: PortfolioBookTrade[] = [
      makeTrade({
        id: "t-buy",
        date: "2027-01-10",
        kind: "buy",
        quantity: 100,
        unit_price: 50,
        fee: 10,
        updated_at: 9999,
      }),
      makeTrade({
        id: "t-sell",
        date: "2027-01-10",
        kind: "sell",
        quantity: 40,
        unit_price: 60,
        fee: 5,
        updated_at: 1000,
      }),
    ];
    const res = replayPortfolioBookTrades(trades);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.quantity).toBeCloseTo(60, 8);
    expect(res.realizedByTradeId.get("t-sell")).toBeCloseTo(391, 8);
  });
});

describe("portfolio holdings sync plumbing", () => {
  it("collects dirty portfolioInstruments, portfolioPositions, and portfolioTrades and emits portfolio domain", () => {
    const now = 5000;
    const state = {
      ...DEFAULT_STATE,
      portfolioInstruments: [
        makeInstr({ id: "i-dirty", updated_at: now }),
        makeInstr({ id: "i-clean", updated_at: 100 }),
      ],
      portfolioPositions: [
        {
          id: "ppos-i-dirty",
          book_id: "book-1",
          instrument_id: "i-dirty",
          quantity: 10,
          cost_basis: 1000,
          updated_at: now,
          is_deleted: 0,
        },
      ],
      portfolioTrades: [makeTrade({ id: "t-dirty", updated_at: now })],
    };
    const collected = collectLocalChanges(
      state as unknown as Parameters<typeof collectLocalChanges>[0],
      {
        pushSince: 1000,
        userId: "u-1",
        wantPersonal: false,
        wantLedgers: true,
      },
    );
    expect(collected.portfolioInstruments.map((x) => x.id)).toEqual([
      "i-dirty",
    ]);
    expect(collected.portfolioPositions.map((x) => x.id)).toEqual([
      "ppos-i-dirty",
    ]);
    expect(collected.portfolioTrades.map((x) => x.id)).toEqual(["t-dirty"]);
    expect(
      domainsFromOutboundChanges({
        portfolioTrades: collected.portfolioTrades,
      }),
    ).toContain("portfolio");
  });
});
