import { describe, expect, it } from "vitest";
import {
  buildMonthlyDividendSeries,
  computeDividendCoverage,
  emptyDividendYearStats,
} from "@/shared/model/finance/dividendReport";

describe("buildMonthlyDividendSeries", () => {
  it("builds 12 ordered months splitting cash and DRIP totals", () => {
    const stats = {
      ...emptyDividendYearStats(2026),
      total_twd: 15000,
      cash_twd: 12000,
      drip_twd: 3000,
      month_totals_twd: { "2026-03": 12000, "2026-09": 3000 },
      items: [
        {
          id: "div-1",
          date: "2026-03-15",
          month: "2026-03",
          instrument_id: "i1",
          instrument_label: "00878",
          currency: "TWD",
          amount_native: 12000,
          amount_twd: 12000,
          is_drip: false,
          description: null,
        },
        {
          id: "div-2",
          date: "2026-09-10",
          month: "2026-09",
          instrument_id: "i2",
          instrument_label: "Fund",
          currency: "TWD",
          amount_native: 3000,
          amount_twd: 3000,
          is_drip: true,
          description: null,
        },
      ],
    };

    const series = buildMonthlyDividendSeries(2026, stats);
    expect(series).toHaveLength(12);
    expect(series[0]).toMatchObject({
      month: "2026-01",
      monthDot: "2026.01",
      monthIndex: 1,
      label: "1月",
      totalTwd: 0,
      count: 0,
    });
    expect(series[2]).toMatchObject({
      month: "2026-03",
      totalTwd: 12000,
      cashTwd: 12000,
      dripTwd: 0,
      count: 1,
    });
    expect(series[8]).toMatchObject({
      month: "2026-09",
      totalTwd: 3000,
      cashTwd: 0,
      dripTwd: 3000,
      count: 1,
    });
  });
});

describe("computeDividendCoverage", () => {
  it("computes annualized, YTD, peak month, actual expense, and >100% capped retirement coverage", () => {
    const stats = {
      ...emptyDividendYearStats(2026),
      total_twd: 600_000, // 50,000 / month annualized
      month_totals_twd: { "2026-03": 200_000, "2026-08": 400_000 },
      items: [
        {
          id: "d1",
          date: "2026-03-01",
          month: "2026-03",
          instrument_id: "i1",
          instrument_label: "0050",
          currency: "TWD",
          amount_native: 200_000,
          amount_twd: 200_000,
          is_drip: false,
          description: null,
        },
        {
          id: "d2",
          date: "2026-08-01",
          month: "2026-08",
          instrument_id: "i1",
          instrument_label: "0050",
          currency: "TWD",
          amount_native: 400_000,
          amount_twd: 400_000,
          is_drip: false,
          description: null,
        },
      ],
    };

    const summary = computeDividendCoverage({
      stats,
      yearExpenseMonths: [
        { expense_twd: 100_000 },
        { expense_twd: 0 }, // ignored
        { expense_twd: 100_000 },
      ],
      retirementMonthlyExpenseTwd: 40_000,
      currentYear: 2026,
      currentMonth: 10,
    });

    expect(summary.annualTotalTwd).toBe(600_000);
    expect(summary.annualizedMonthlyTwd).toBe(50_000);
    expect(summary.ytdMonthCount).toBe(10);
    expect(summary.ytdMonthlyTwd).toBe(60_000);
    expect(summary.peakMonth).toEqual({
      month: "2026-08",
      monthIndex: 8,
      amountTwd: 400_000,
    });
    expect(summary.actualExpense).toEqual({
      monthlyExpenseTwd: 100_000,
      ratioPercent: 50,
      barPercent: 50,
      activeMonthCount: 2,
    });
    // 50,000 / 40,000 = 125%, bar capped at 100%
    expect(summary.retirementExpense).toEqual({
      monthlyExpenseTwd: 40_000,
      ratioPercent: 125,
      barPercent: 100,
      activeMonthCount: null,
    });
  });

  it("handles zero/missing denominators and non-current years safely without NaN/Infinity", () => {
    const stats = emptyDividendYearStats(2025);
    const summary = computeDividendCoverage({
      stats,
      yearExpenseMonths: [{ expense_twd: 0 }],
      retirementMonthlyExpenseTwd: 0,
      currentYear: 2026,
      currentMonth: 12,
    });

    expect(summary.ytdMonthCount).toBeNull();
    expect(summary.ytdMonthlyTwd).toBeNull();
    expect(summary.peakMonth).toBeNull();
    expect(summary.actualExpense).toBeNull();
    expect(summary.retirementExpense).toBeNull();
  });
});
