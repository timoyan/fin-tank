/** @vitest-environment node */
import { describe, expect, it, vi } from "vitest";
import {
  aggregateMonthStats,
  computeNetWorthTwd,
  getMonthStats,
  getPersonalSnapshot,
  isExcludedFromMonthStats,
  monthDateRange,
  toTwd,
} from "./projections";

describe("mcp projections", () => {
  it("toTwd matches client FX semantics", () => {
    expect(toTwd(10, "USD", { USD: 0.03 })).toBeCloseTo(333.333, 2);
    expect(toTwd(10, "USD", { USD: 0.03 }, 0.05)).toBeCloseTo(200, 5);
    expect(toTwd(100, "TWD", {})).toBe(100);
  });

  it("net worth uses asset tanks + positions; excludes loans/shared (pure)", () => {
    const net = computeNetWorthTwd(
      [
        {
          classification: "asset",
          balance_native: 1000,
          balance_twd: 1000,
        },
        {
          classification: "liability",
          balance_native: -500,
          balance_twd: -500,
        },
      ],
      200,
    );
    // liability ignored; loans/shared never passed in — SC-006a: only D1 personal data
    expect(net).toBe(1200);
  });

  it("month stats exclude 系統 group and 初始化 category; skip transfers/buy/sell", () => {
    expect(isExcludedFromMonthStats("初始化", "日常")).toBe(true);
    expect(isExcludedFromMonthStats("薪水", "系統")).toBe(true);
    expect(isExcludedFromMonthStats("薪水", "收入")).toBe(false);

    const stats = aggregateMonthStats(
      "2026-08",
      [
        {
          id: "1",
          date: "2026-08-01",
          amount: 5000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "salary",
          category_name: "薪水",
          group_name: "收入",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "2",
          date: "2026-08-02",
          amount: -300,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "food",
          category_name: "餐飲",
          group_name: "支出",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "3",
          date: "2026-08-03",
          amount: 10000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "init",
          category_name: "初始化",
          group_name: "系統",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "4",
          date: "2026-08-04",
          amount: 100,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "x",
          category_name: "轉帳",
          group_name: "系統",
          dest_funding_id: "other",
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "5",
          date: "2026-08-05",
          amount: -50,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "buy",
          category_name: "買入",
          group_name: "投資",
          dest_funding_id: null,
          kind: "buy",
          is_deleted: 0,
        },
      ],
      {},
    );
    expect(stats.income_twd).toBe(5000);
    expect(stats.expense_twd).toBe(300);
    expect(stats.net_twd).toBe(4700);
    expect(stats.investment_pnl_twd).toBe(0);
  });

  it("separates investment P&L (dividend, fee, realized, and 投資 group) from operating income/expense", () => {
    const stats = aggregateMonthStats(
      "2026-08",
      [
        {
          id: "1",
          date: "2026-08-01",
          amount: 50000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "salary",
          category_name: "薪水",
          group_name: "薪資明細",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "2",
          date: "2026-08-02",
          amount: -12000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "food",
          category_name: "餐飲",
          group_name: "固定支出",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "3",
          date: "2026-08-05",
          amount: -30000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "invest_realized_loss",
          category_name: "已實現虧損",
          group_name: "投資",
          dest_funding_id: null,
          kind: "realized",
          is_deleted: 0,
        },
        {
          id: "4",
          date: "2026-08-06",
          amount: 2000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "invest_dividend",
          category_name: "股票配息",
          group_name: "投資",
          dest_funding_id: null,
          kind: "dividend",
          is_deleted: 0,
        },
        {
          id: "5",
          date: "2026-08-07",
          amount: -100,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "invest_fee",
          category_name: "交易手續費",
          group_name: "投資",
          dest_funding_id: null,
          kind: "fee",
          is_deleted: 0,
        },
      ],
      {},
    );
    expect(stats.income_twd).toBe(50000);
    expect(stats.expense_twd).toBe(12000);
    expect(stats.net_twd).toBe(38000);
    expect(stats.investment_pnl_twd).toBe(-28100);
    expect(stats.by_category).toEqual(
      expect.arrayContaining([
        {
          category_id: "invest_realized_loss",
          category_name: "已實現虧損",
          amount_twd: -30000,
        },
        {
          category_id: "invest_dividend",
          category_name: "股票配息",
          amount_twd: 2000,
        },
      ]),
    );
  });

  it("SC-006a: projection helpers only consume caller-supplied D1-shaped rows (no local store)", () => {
    // Documented contract: getPersonalSnapshot / getMonthStats query D1 only.
    // Local-only unsynced rows never appear because they are not in the input arrays.
    const stats = aggregateMonthStats("2026-08", [], {});
    expect(stats.income_twd).toBe(0);
    expect(stats.by_category).toEqual([]);
  });

  it("T014 [US3]: getPersonalSnapshot queries transactions with filtering; never queries unfiltered full history", async () => {
    const executedQueries: string[] = [];
    const mockAll = vi.fn().mockResolvedValue({ results: [] });
    const mockFirst = vi.fn().mockResolvedValue(null);
    const mockBind = vi
      .fn()
      .mockReturnValue({ all: mockAll, first: mockFirst });
    const mockPrepare = vi.fn().mockImplementation((query: string) => {
      executedQueries.push(query);
      return { bind: mockBind };
    });
    const mockDb = { prepare: mockPrepare } as unknown as D1Database;

    await getPersonalSnapshot(mockDb, "user_123");

    // Filter transaction queries
    const txQueries = executedQueries.filter((q) =>
      q.includes("FROM transactions"),
    );
    expect(txQueries.length).toBeGreaterThan(0);

    for (const sql of txQueries) {
      // Must contain filtering: is_deleted or date range
      const hasFilter =
        sql.includes("is_deleted = 0") ||
        (sql.includes("t.date >=") && sql.includes("t.date <"));
      expect(hasFilter).toBe(true);

      // Must NOT be bare `WHERE user_id = ?` without is_deleted or date filter
      const isBare =
        sql.replace(/\s+/g, " ").includes("WHERE user_id = ?") &&
        !sql.includes("is_deleted") &&
        !sql.includes("t.date");
      expect(isBare).toBe(false);
    }
  });

  it("monthDateRange computes correct start and next month boundary for normal and cross-year months", () => {
    expect(monthDateRange("2026-08")).toEqual({
      start: "2026-08-01",
      end: "2026-09-01",
    });
    expect(monthDateRange("2026-12")).toEqual({
      start: "2026-12-01",
      end: "2027-01-01",
    });
    expect(monthDateRange("2026-01")).toEqual({
      start: "2026-01-01",
      end: "2026-02-01",
    });
  });

  it("getMonthStats uses date >= start AND date < end range query", async () => {
    let capturedQuery = "";
    let capturedBinds: unknown[] = [];
    const mockAll = vi.fn().mockResolvedValue({ results: [] });
    const mockBind = vi.fn().mockImplementation((...binds: unknown[]) => {
      capturedBinds = binds;
      return { all: mockAll };
    });
    const mockPrepare = vi.fn().mockImplementation((query: string) => {
      capturedQuery = query;
      return { bind: mockBind };
    });
    const mockDb = { prepare: mockPrepare } as unknown as D1Database;

    await getMonthStats(mockDb, "u_test", "2026-08", { USD: 0.03 });

    expect(capturedQuery).toContain("t.date >= ? AND t.date < ?");
    expect(capturedBinds).toEqual(["u_test", "2026-08-01", "2026-09-01"]);
  });
});
