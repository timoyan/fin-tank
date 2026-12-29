import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import {
  affectsMonthProjection,
  affectsTankBalance,
  canRecordDividendAssetClass,
  formatInstrumentLabel,
  formatPositionTradeKindLabel,
  getPersonalNetWorthTwd,
  getPortfolioTotalsTwd,
  getPositionViews,
  isPersonalInvestmentTransaction,
  listPositionTradeDetails,
  listRecentDashboardInvestRows,
  listRecentDashboardTransactions,
  normalizeInstrument,
  normalizeTxKind,
  pickDefaultDividendCategoryId,
  sumPositionDividends,
} from "@/shared/model/finance/portfolio";
import { projectTanksWithBalancesFromLedger } from "@/shared/model/finance/projections";
import type {
  Instrument,
  Position,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

function tx(partial: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx1",
    date: "2026-07-26",
    category_id: "c1",
    amount: -100,
    source_funding_id: "tank1",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function instrument(partial: Partial<Instrument> = {}): Instrument {
  return {
    id: "inst1",
    symbol: "0050",
    name: "元大台灣50",
    currency: "TWD",
    asset_class: "etf",
    last_price: 100,
    last_price_at: 1,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function position(partial: Partial<Position> = {}): Position {
  return {
    id: "pos1",
    instrument_id: "inst1",
    quantity: 10,
    cost_basis: 1000,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function stateWith(partial: Partial<SystemState>): SystemState {
  return { ...DEFAULT_STATE, ...partial };
}

describe("normalizeTxKind", () => {
  it("defaults missing kind to cash", () => {
    expect(normalizeTxKind(tx())).toBe("cash");
    expect(normalizeTxKind(tx({ kind: "buy" }))).toBe("buy");
  });
});

describe("listRecentDashboardTransactions", () => {
  it("classifies cash vs invest mutually exclusively", () => {
    const list = [
      tx({ id: "c1", kind: "cash", description: "午餐", date: "2026-08-10" }),
      tx({ id: "b1", kind: "buy", description: "買0050", date: "2026-08-09" }),
      tx({
        id: "d1",
        kind: "dividend",
        description: "配息",
        date: "2026-08-08",
      }),
      tx({ id: "missing", description: "無 kind", date: "2026-08-07" }),
    ];
    const cash = listRecentDashboardTransactions(list, "cash");
    const invest = listRecentDashboardTransactions(list, "invest");
    expect(cash.map((t) => t.id)).toEqual(["c1", "missing"]);
    expect(invest.map((t) => t.id)).toEqual(["b1", "d1"]);
    expect(isPersonalInvestmentTransaction(list[0])).toBe(false);
    expect(isPersonalInvestmentTransaction(list[1])).toBe(true);
  });

  it("excludes soft-deleted and respects limit and same-day updated_at", () => {
    const list = [
      tx({
        id: "del",
        kind: "cash",
        description: "刪",
        date: "2026-08-10",
        is_deleted: 1,
      }),
      tx({
        id: "a",
        kind: "cash",
        description: "A",
        date: "2026-08-10",
        updated_at: 1,
      }),
      tx({
        id: "b",
        kind: "cash",
        description: "B",
        date: "2026-08-10",
        updated_at: 9,
      }),
      tx({
        id: "c",
        kind: "cash",
        description: "C",
        date: "2026-08-09",
        updated_at: 99,
      }),
    ];
    expect(
      listRecentDashboardTransactions(list, "cash", 2).map((t) => t.id),
    ).toEqual(["b", "a"]);
  });
});

describe("listRecentDashboardInvestRows", () => {
  it("resolves instrument label, quantity, kind, and amount", () => {
    const rows = listRecentDashboardInvestRows({
      instruments: [
        instrument({ id: "inst1", symbol: "0050", name: "元大台灣50" }),
      ],
      positions: [position({ id: "pos1", instrument_id: "inst1" })],
      transactions: [
        tx({
          id: "buy1",
          kind: "buy",
          date: "2026-08-09",
          amount: -1000,
          position_id: "pos1",
          quantity: 10,
        }),
        tx({
          id: "fee1",
          kind: "fee",
          date: "2026-08-08",
          amount: -5,
          position_id: "pos1",
          quantity: null,
        }),
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: "buy1",
      kindLabel: "買入",
      instrumentLabel: "0050 元大台灣50",
      quantity: 10,
      amount: -1000,
    });
    expect(rows[1]).toMatchObject({
      id: "fee1",
      kindLabel: "手續費",
      instrumentLabel: "0050 元大台灣50",
      quantity: null,
      amount: -5,
    });
  });
});

describe("formatInstrumentLabel", () => {
  it("avoids duplicating symbol when name already contains it", () => {
    expect(formatInstrumentLabel({ symbol: "0050", name: "0050" })).toBe(
      "0050",
    );
    expect(
      formatInstrumentLabel({ symbol: "0050", name: "元大台灣50(0050)" }),
    ).toBe("元大台灣50(0050)");
    expect(formatInstrumentLabel({ symbol: "AAPL", name: "Apple" })).toBe(
      "AAPL Apple",
    );
    expect(
      formatInstrumentLabel({ symbol: "AAPL", name: "Apple" }, " · "),
    ).toBe("AAPL · Apple");
    expect(formatInstrumentLabel({ symbol: "", name: "OnlyName" })).toBe(
      "OnlyName",
    );
    expect(formatInstrumentLabel({ symbol: "SYM", name: "" })).toBe("SYM");
    expect(formatInstrumentLabel({ symbol: "LongSymbol", name: "Long" })).toBe(
      "LongSymbol",
    );
  });
});

describe("affectsTankBalance", () => {
  it("skips soft-deleted and realized rows", () => {
    expect(affectsTankBalance(tx())).toBe(true);
    expect(affectsTankBalance(tx({ kind: "buy" }))).toBe(true);
    expect(affectsTankBalance(tx({ kind: "dividend" }))).toBe(true);
    expect(affectsTankBalance(tx({ kind: "realized" }))).toBe(false);
    expect(affectsTankBalance(tx({ is_deleted: 1 }))).toBe(false);
  });
});

describe("affectsMonthProjection", () => {
  it("skips transfers, buy/sell principal, and soft-deleted", () => {
    expect(affectsMonthProjection(tx())).toBe(true);
    expect(affectsMonthProjection(tx({ kind: "fee" }))).toBe(true);
    expect(affectsMonthProjection(tx({ kind: "dividend" }))).toBe(true);
    expect(affectsMonthProjection(tx({ kind: "buy" }))).toBe(false);
    expect(affectsMonthProjection(tx({ kind: "sell" }))).toBe(false);
    expect(affectsMonthProjection(tx({ dest_funding_id: "other_tank" }))).toBe(
      false,
    );
    expect(affectsMonthProjection(tx({ is_deleted: 1 }))).toBe(false);
  });
});

describe("getPositionViews", () => {
  it("computes market value and unrealized pnl", () => {
    const views = getPositionViews(
      stateWith({
        instruments: [instrument({ last_price: 150 })],
        positions: [position({ quantity: 20, cost_basis: 2200 })],
      }),
    );
    expect(views).toHaveLength(1);
    expect(views[0].market_value).toBe(3000);
    expect(views[0].unrealized_pnl).toBe(800);
    expect(views[0].instrument.symbol).toBe("0050");
  });

  it("omits soft-deleted positions, instruments, and orphan positions", () => {
    const views = getPositionViews(
      stateWith({
        instruments: [
          instrument({ id: "live" }),
          instrument({ id: "gone", is_deleted: 1 }),
        ],
        positions: [
          position({ id: "ok", instrument_id: "live" }),
          position({
            id: "del-pos",
            instrument_id: "live",
            is_deleted: 1,
          }),
          position({ id: "orphan", instrument_id: "missing" }),
          position({ id: "on-gone", instrument_id: "gone" }),
        ],
      }),
    );
    expect(views.map((v) => v.id)).toEqual(["ok"]);
  });

  it("tolerates missing instruments/positions arrays", () => {
    expect(
      getPositionViews(
        stateWith({
          instruments: undefined as unknown as Instrument[],
          positions: undefined as unknown as Position[],
        }),
      ),
    ).toEqual([]);
  });
});

describe("getPortfolioTotalsTwd", () => {
  it("sums TWD positions and converts foreign via rates", () => {
    const state = stateWith({
      instruments: [
        instrument({
          id: "twd",
          symbol: "0050",
          name: "0050",
          currency: "TWD",
          last_price: 100,
        }),
        instrument({
          id: "usd",
          symbol: "AAPL",
          name: "Apple",
          currency: "USD",
          last_price: 200,
        }),
      ],
      positions: [
        position({
          id: "p-twd",
          instrument_id: "twd",
          quantity: 10,
          cost_basis: 900,
        }),
        position({
          id: "p-usd",
          instrument_id: "usd",
          quantity: 2,
          cost_basis: 300,
        }),
      ],
    });
    // USD: cost 300/0.03=10000, market 400/0.03=13333.33
    const totals = getPortfolioTotalsTwd(state, { TWD: 1, USD: 0.03 });
    expect(totals.cost).toBe(10900);
    expect(totals.market).toBe(14333.33);
    expect(totals.unrealized).toBe(3433.33);
  });

  it("leaves foreign amounts unchanged when rate is missing or zero", () => {
    const state = stateWith({
      instruments: [
        instrument({
          id: "usd",
          symbol: "AAPL",
          name: "Apple",
          currency: "USD",
          last_price: 50,
        }),
      ],
      positions: [
        position({
          instrument_id: "usd",
          quantity: 2,
          cost_basis: 80,
        }),
      ],
    });
    expect(getPortfolioTotalsTwd(state, {})).toEqual({
      cost: 80,
      market: 100,
      unrealized: 20,
    });
    expect(getPortfolioTotalsTwd(state, { USD: 0 })).toEqual({
      cost: 80,
      market: 100,
      unrealized: 20,
    });
  });
});

describe("getPersonalNetWorthTwd", () => {
  it("adds personal portfolio market value to tank net worth", () => {
    const state = stateWith({
      fundingLocations: [
        {
          id: "cash",
          name: "活存",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        tx({
          id: "seed",
          amount: 10_000,
          source_funding_id: "cash",
          dest_funding_id: null,
          kind: "cash",
        }),
      ],
      instruments: [
        instrument({
          id: "etf",
          symbol: "0050",
          last_price: 100,
          currency: "TWD",
        }),
      ],
      positions: [
        position({
          id: "p1",
          instrument_id: "etf",
          quantity: 10,
          cost_basis: 800,
        }),
      ],
    });
    const tanks = projectTanksWithBalancesFromLedger(state);
    const parts = getPersonalNetWorthTwd(state, { TWD: 1 }, tanks);
    expect(parts.tanks).toBe(10_000);
    expect(parts.portfolio).toBe(1_000);
    expect(parts.sharedBooks).toBe(0);
    expect(parts.total).toBe(11_000);
  });

  it("includes my shared book equity when userId is provided", () => {
    const state = stateWith({
      fundingLocations: [
        {
          id: "cash",
          name: "活存",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        tx({
          id: "seed",
          amount: 5_000,
          source_funding_id: "cash",
          dest_funding_id: null,
          kind: "cash",
        }),
      ],
      portfolioBooks: [
        {
          id: "b1",
          name: "家庭",
          currency: "TWD",
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      portfolioMembers: [
        {
          book_id: "b1",
          user_id: "u1",
          role: "owner",
          nickname: "Me",
          updated_at: 1,
        },
      ],
      portfolioCapitalEvents: [
        {
          id: "c1",
          book_id: "b1",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 200,
          currency: "TWD",
          note: null,
          created_by: "u1",
          date: "2026-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "c2",
          book_id: "b1",
          kind: "pnl",
          member_user_id: "u1",
          participant_id: null,
          amount: 50,
          currency: "TWD",
          note: null,
          created_by: "u1",
          date: "2026-02-01",
          updated_at: 2,
          is_deleted: 0,
        },
      ],
    });
    const tanks = projectTanksWithBalancesFromLedger(state);
    const withoutUser = getPersonalNetWorthTwd(state, { TWD: 1 }, tanks);
    expect(withoutUser.sharedBooks).toBe(0);
    expect(withoutUser.total).toBe(5_000);

    const withUser = getPersonalNetWorthTwd(state, { TWD: 1 }, tanks, {
      userId: "u1",
    });
    expect(withUser.sharedBooks).toBe(250);
    expect(withUser.total).toBe(5_250);
  });
});

describe("formatPositionTradeKindLabel", () => {
  it("maps known investment kinds to Chinese labels", () => {
    expect(formatPositionTradeKindLabel("buy")).toBe("買入");
    expect(formatPositionTradeKindLabel("sell")).toBe("賣出");
    expect(formatPositionTradeKindLabel("dividend")).toBe("配息");
    expect(formatPositionTradeKindLabel("fee")).toBe("手續費");
    expect(formatPositionTradeKindLabel("realized")).toBe("已實現損益");
  });

  it("falls back to the raw kind for unknown/missing values", () => {
    expect(formatPositionTradeKindLabel(undefined)).toBe("cash");
    expect(formatPositionTradeKindLabel("cash")).toBe("cash");
  });
});

describe("listPositionTradeDetails", () => {
  it("returns empty list for a position with no transactions", () => {
    expect(
      listPositionTradeDetails(stateWith({ transactions: [] }), "pos1"),
    ).toEqual([]);
  });

  it("filters by position_id, excludes soft-deleted, resolves funding/category labels, sorts (date desc, id desc)", () => {
    const state = stateWith({
      banks: [
        {
          id: "bank1",
          name: "第一銀行",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "checking1",
          name: "活存",
          kind: "bank_account",
          bank_id: "bank1",
          currency: "TWD",
          balance: 0,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "cat_realized",
          group_id: "g1",
          name: "投資損益",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        tx({
          id: "buy-a",
          kind: "buy",
          position_id: "pos1",
          date: "2026-01-02",
          quantity: 10,
          amount: -1000,
          source_funding_id: "checking1",
          category_id: "system-buy",
        }),
        tx({
          id: "buy-b",
          kind: "buy",
          position_id: "pos1",
          date: "2026-01-02",
          quantity: 5,
          amount: -500,
          source_funding_id: "checking1",
          category_id: "system-buy",
        }),
        tx({
          id: "sell-a",
          kind: "sell",
          position_id: "pos1",
          date: "2026-01-03",
          quantity: 4,
          amount: 500,
          source_funding_id: "checking1",
          category_id: "system-sell",
        }),
        tx({
          id: "realized-a",
          kind: "realized",
          position_id: "pos1",
          date: "2026-01-03",
          quantity: 4,
          amount: 100,
          source_funding_id: "checking1",
          category_id: "cat_realized",
        }),
        tx({
          id: "deleted-buy",
          kind: "buy",
          position_id: "pos1",
          date: "2026-01-04",
          quantity: 1,
          amount: -100,
          source_funding_id: "checking1",
          category_id: "system-buy",
          is_deleted: 1,
        }),
        tx({
          id: "other-position",
          kind: "buy",
          position_id: "pos-other",
          date: "2026-01-05",
          quantity: 1,
          amount: -100,
          source_funding_id: "checking1",
          category_id: "system-buy",
        }),
      ],
    });

    const rows = listPositionTradeDetails(state, "pos1");

    expect(rows.map((r) => r.id)).toEqual([
      "sell-a",
      "realized-a",
      "buy-b",
      "buy-a",
    ]);
    expect(rows.find((r) => r.id === "realized-a")?.fundingLabel).toContain(
      "第一銀行",
    );
    expect(rows.find((r) => r.id === "realized-a")?.categoryLabel).toBe(
      "投資損益",
    );
    // buy/sell 本金用系統佔位 category_id，找不到對應科目 → 回退「—」
    expect(rows.find((r) => r.id === "buy-a")?.categoryLabel).toBe("—");
  });

  it("falls back to raw funding id when the funding location is missing", () => {
    const state = stateWith({
      transactions: [
        tx({
          id: "buy-a",
          kind: "buy",
          position_id: "pos1",
          date: "2026-01-02",
          quantity: 10,
          amount: -1000,
          source_funding_id: "gone-tank",
          category_id: "system-buy",
        }),
      ],
    });
    const rows = listPositionTradeDetails(state, "pos1");
    expect(rows[0].fundingLabel).toBe("gone-tank");
  });
});

describe("normalizeInstrument", () => {
  it("defaults asset_class to stock and accepts etf/fund", () => {
    expect(normalizeInstrument({ id: "a", symbol: "X" }).asset_class).toBe(
      "stock",
    );
    expect(
      normalizeInstrument({ id: "a", symbol: "X", asset_class: "etf" })
        .asset_class,
    ).toBe("etf");
    expect(
      normalizeInstrument({ id: "a", symbol: "X", asset_class: "fund" })
        .asset_class,
    ).toBe("fund");
  });

  it("defaults the fund NAV data-source fields to null when missing", () => {
    const inst = normalizeInstrument({ id: "a", symbol: "X" });
    expect(inst.data_source_provider).toBeNull();
    expect(inst.data_source_code).toBeNull();
    expect(inst.last_synced_nav_date).toBeNull();
  });

  it("normalizes an unknown provider string to null (unlinked)", () => {
    const inst = normalizeInstrument({
      id: "a",
      symbol: "X",
      data_source_provider: "some-other-vendor",
      data_source_code: "ESI069",
    });
    expect(inst.data_source_provider).toBeNull();
    expect(inst.data_source_code).toBeNull();
  });

  it("treats a half-populated data-source pair as fully unlinked (VR-02)", () => {
    const providerOnly = normalizeInstrument({
      id: "a",
      symbol: "X",
      data_source_provider: "sitca_fund",
      data_source_code: null,
    });
    expect(providerOnly.data_source_provider).toBeNull();
    expect(providerOnly.data_source_code).toBeNull();

    const codeOnly = normalizeInstrument({
      id: "a",
      symbol: "X",
      data_source_provider: null,
      data_source_code: "ESI069",
    });
    expect(codeOnly.data_source_provider).toBeNull();
    expect(codeOnly.data_source_code).toBeNull();
  });

  it("keeps a fully-populated data-source pair and the synced date", () => {
    const inst = normalizeInstrument({
      id: "a",
      symbol: "X",
      data_source_provider: "sitca_fund",
      data_source_code: "diob2",
      last_synced_nav_date: "2026-08-07",
    });
    expect(inst.data_source_provider).toBe("sitca_fund");
    expect(inst.data_source_code).toBe("DIOB2");
    expect(inst.last_synced_nav_date).toBe("2026-08-07");
  });

  it("unlinks legacy eastspring and fundrich while keeping last_price", () => {
    const eastspringInst = normalizeInstrument({
      id: "a",
      symbol: "X",
      last_price: 153.83,
      data_source_provider: "eastspring",
      data_source_code: "ESI069",
      last_synced_nav_date: "2026-08-07",
    });
    expect(eastspringInst.data_source_provider).toBeNull();
    expect(eastspringInst.data_source_code).toBeNull();
    expect(eastspringInst.last_synced_nav_date).toBeNull();
    expect(eastspringInst.last_price).toBe(153.83);

    const fundrichInst = normalizeInstrument({
      id: "b",
      symbol: "Y",
      last_price: 42.5,
      last_price_at: 12345,
      data_source_provider: "fundrich",
      data_source_code: "ESI069",
      last_synced_nav_date: "2026-08-07",
    });
    expect(fundrichInst.data_source_provider).toBeNull();
    expect(fundrichInst.data_source_code).toBeNull();
    expect(fundrichInst.last_synced_nav_date).toBeNull();
    expect(fundrichInst.last_price).toBe(42.5);
    expect(fundrichInst.last_price_at).toBe(12345);
  });
});

describe("dividend helpers", () => {
  it("canRecordDividendAssetClass allows only fund and etf", () => {
    expect(canRecordDividendAssetClass("fund")).toBe(true);
    expect(canRecordDividendAssetClass("etf")).toBe(true);
    expect(canRecordDividendAssetClass("stock")).toBe(false);
    expect(canRecordDividendAssetClass(undefined)).toBe(false);
  });

  it("sumPositionDividends sums active dividend rows for the given position", () => {
    const txs = [
      tx({ id: "d1", kind: "dividend", position_id: "pos1", amount: 120.5 }),
      tx({ id: "d2", kind: "dividend", position_id: "pos1", amount: 79.5 }),
      tx({
        id: "d3",
        kind: "dividend",
        position_id: "pos1",
        amount: 999,
        is_deleted: 1,
      }),
      tx({ id: "b1", kind: "buy", position_id: "pos1", amount: -1000 }),
      tx({ id: "d-other", kind: "dividend", position_id: "pos2", amount: 50 }),
    ];
    expect(sumPositionDividends(txs, "pos1")).toBe(200);
    expect(sumPositionDividends(txs, "missing")).toBe(0);
  });

  it("pickDefaultDividendCategoryId matches only 配息 income categories and prefers 投資 group", () => {
    const groups = [
      {
        id: "g_other",
        name: "日常",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "g_invest",
        name: "投資",
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    expect(
      pickDefaultDividendCategoryId(
        [
          {
            id: "c_exp",
            group_id: "g_invest",
            name: "配息手續費",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_other_div",
            group_id: "g_other",
            name: "現金配息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_inv_div",
            group_id: "g_invest",
            name: "ETF配息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        groups,
      ),
    ).toBe("c_inv_div");

    expect(
      pickDefaultDividendCategoryId(
        [
          {
            id: "c_inv_other",
            group_id: "g_invest",
            name: "已實現損益",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_other_div",
            group_id: "g_other",
            name: "配息收入",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        groups,
      ),
    ).toBe("c_other_div");

    // 「股息」、「薪資」與否定詞「非配息」均不匹配，應回傳空字串
    expect(
      pickDefaultDividendCategoryId(
        [
          {
            id: "c_salary",
            group_id: "g_other",
            name: "薪資",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_stock_div",
            group_id: "g_invest",
            name: "股息",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_non_div",
            group_id: "g_invest",
            name: "非配息收入",
            type: "income",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        groups,
      ),
    ).toBe("");

    expect(pickDefaultDividendCategoryId([], groups)).toBe("");
  });

  it("listPositionTradeDetails exposes transaction description", () => {
    const rows = listPositionTradeDetails(
      stateWith({
        transactions: [
          tx({
            id: "div-1",
            kind: "dividend",
            position_id: "pos1",
            date: "2026-03-01",
            amount: 300,
            description: "Q1季配",
          }),
        ],
      }),
      "pos1",
    );
    expect(rows[0].description).toBe("Q1季配");
  });

  it("normalizeInstrument preserves tw_stock with normalized code and unlinks legacy eastspring", () => {
    const tw = normalizeInstrument({
      id: "i1",
      symbol: "0050.TW",
      name: "元大台灣50",
      currency: "TWD",
      asset_class: "etf",
      data_source_provider: "tw_stock",
      data_source_code: "0050.TW",
      last_synced_nav_date: "2026-12-16",
    });
    expect(tw.data_source_provider).toBe("tw_stock");
    expect(tw.data_source_code).toBe("0050");
    expect(tw.last_synced_nav_date).toBe("2026-12-16");

    const legacy = normalizeInstrument({
      id: "i2",
      symbol: "OLD",
      name: "Legacy",
      currency: "TWD",
      asset_class: "fund",
      data_source_provider: "eastspring",
      data_source_code: "OLD1",
      last_synced_nav_date: "2026-01-01",
    });
    expect(legacy.data_source_provider).toBeNull();
    expect(legacy.data_source_code).toBeNull();
    expect(legacy.last_synced_nav_date).toBeNull();
  });

  it("normalizeInstrument preserves us_stock with normalized code", () => {
    const us = normalizeInstrument({
      id: "i3",
      symbol: "BRK-B",
      name: "Berkshire Hathaway",
      currency: "USD",
      asset_class: "stock",
      data_source_provider: "us_stock",
      data_source_code: "brk-b.us",
      last_synced_nav_date: "2026-12-15",
    });
    expect(us.data_source_provider).toBe("us_stock");
    expect(us.data_source_code).toBe("BRK.B");
    expect(us.last_synced_nav_date).toBe("2026-12-15");
  });
});
