/** @vitest-environment node */
import { describe, expect, it, vi } from "vitest";
import {
  aggregateYearCashflow,
  getYearCashflowStats,
  yearDateRange,
} from "./yearStats";

describe("yearStats", () => {
  it("yearDateRange is half-open calendar year", () => {
    expect(yearDateRange(2026)).toEqual({
      start: "2026-01-01",
      end: "2027-01-01",
    });
  });

  it("aggregates 12 months with exclusions matching Web rules", () => {
    const stats = aggregateYearCashflow(
      2026,
      [
        {
          id: "1",
          date: "2026-03-10",
          amount: 1000,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "inc",
          category_name: "薪水",
          group_name: "收入",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "2",
          date: "2026-03-11",
          amount: -200,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "exp",
          category_name: "午餐",
          group_name: "飲食",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "xfer",
          date: "2026-03-12",
          amount: -50,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "exp",
          category_name: "調撥",
          group_name: "飲食",
          dest_funding_id: "other",
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "buy",
          date: "2026-03-13",
          amount: -300,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "inv",
          category_name: "買入",
          group_name: "投資",
          dest_funding_id: null,
          kind: "buy",
          is_deleted: 0,
        },
        {
          id: "sys",
          date: "2026-03-14",
          amount: -10,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "sys",
          category_name: "初始化",
          group_name: "系統",
          dest_funding_id: null,
          kind: "cash",
          is_deleted: 0,
        },
        {
          id: "realized-loss",
          date: "2026-03-15",
          amount: -5000,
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
          id: "div",
          date: "2026-03-16",
          amount: 1200,
          currency: "TWD",
          exchange_rate: 1,
          category_id: "invest_dividend",
          category_name: "股票配息",
          group_name: "投資",
          dest_funding_id: null,
          kind: "dividend",
          is_deleted: 0,
        },
      ],
      {},
    );

    expect(stats.year).toBe(2026);
    expect(stats.months).toHaveLength(12);
    const mar = stats.months[2];
    expect(mar.month).toBe("2026-03");
    expect(mar.income_twd).toBe(1000);
    expect(mar.expense_twd).toBe(200);
    expect(mar.net_twd).toBe(800);
    expect(mar.investment_pnl_twd).toBe(-3800);
    expect(mar.by_category).toEqual(
      expect.arrayContaining([
        { category_id: "inc", amount_twd: 1000 },
        { category_id: "exp", amount_twd: -200 },
        { category_id: "invest_realized_loss", amount_twd: -5000 },
        { category_id: "invest_dividend", amount_twd: 1200 },
      ]),
    );
    expect(stats.months[0].income_twd).toBe(0);
    expect(stats.months[0].investment_pnl_twd).toBe(0);
  });

  it("getYearCashflowStats queries year range on D1", async () => {
    const all = vi.fn().mockResolvedValue({ results: [] });
    const bind = vi.fn().mockReturnValue({ all });
    const prepare = vi.fn().mockReturnValue({ bind });
    const mockDb = { prepare } as unknown as D1Database;

    await getYearCashflowStats(mockDb, "u1", 2026, { USD: 0.03 });

    expect(prepare).toHaveBeenCalled();
    expect(bind).toHaveBeenCalledWith("u1", "2026-01-01", "2027-01-01");
  });
});
