/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  aggregateDividendYearStats,
  type DividendTxRow,
} from "./dividendYearStats";

describe("aggregateDividendYearStats", () => {
  it("computes multi-currency locked FX + fallback FX, cash vs DRIP pairing, and cent-safe totals", () => {
    const rows: DividendTxRow[] = [
      {
        id: "div-pos1-100",
        date: "2026-03-15",
        amount: 12000,
        currency: "TWD",
        exchange_rate: 1,
        description: " Q1 配息 ",
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos1",
        instrument_id: "inst_00878",
        instrument_symbol: "00878",
        instrument_name: "國泰永續高股息",
        instrument_currency: "TWD",
      },
      {
        id: "div-pos2-200",
        date: "2026-06-15",
        amount: 100,
        currency: "USD",
        exchange_rate: 0.03125, // 100 / 0.03125 = 3200 TWD
        description: "DRIP",
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos2",
        instrument_id: "inst_vti",
        instrument_symbol: "VTI",
        instrument_name: "Vanguard Total",
        instrument_currency: "USD",
      },
      {
        id: "div-pos2-300",
        date: "2026-09-15",
        amount: 50,
        currency: "USD",
        exchange_rate: null, // fallback to rates.USD = 0.025 -> 2000 TWD
        description: "",
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos2",
        instrument_id: "inst_vti",
        instrument_symbol: "VTI",
        instrument_name: "Vanguard Total",
        instrument_currency: "USD",
      },
      // Deleted dividend must be excluded
      {
        id: "div-pos1-999",
        date: "2026-12-01",
        amount: 9999,
        currency: "TWD",
        exchange_rate: 1,
        description: "deleted",
        kind: "dividend",
        is_deleted: 1,
        position_id: "pos1",
        instrument_id: "inst_00878",
        instrument_symbol: "00878",
        instrument_name: "國泰永續高股息",
        instrument_currency: "TWD",
      },
      // Non-dividend buy row must be excluded even if passed
      {
        id: "drip-pos2-200",
        date: "2026-06-15",
        amount: -100,
        currency: "USD",
        exchange_rate: 0.03125,
        description: "DRIP buy",
        kind: "buy",
        is_deleted: 0,
        position_id: "pos2",
        instrument_id: "inst_vti",
        instrument_symbol: "VTI",
        instrument_name: "Vanguard Total",
        instrument_currency: "USD",
      },
    ];

    const dripBuyIds = new Set(["drip-pos2-200"]);
    const stats = aggregateDividendYearStats(2026, rows, dripBuyIds, {
      USD: 0.025,
    });

    expect(stats.year).toBe(2026);
    expect(stats.total_twd).toBe(17200);
    expect(stats.cash_twd).toBe(14000);
    expect(stats.drip_twd).toBe(3200);
    expect(stats.total_twd).toBe(stats.cash_twd + stats.drip_twd);
    expect(stats.payout_count).toBe(3);
    expect(stats.cash_count).toBe(2);
    expect(stats.drip_count).toBe(1);

    expect(stats.month_totals_twd).toEqual({
      "2026-03": 12000,
      "2026-06": 3200,
      "2026-09": 2000,
    });
    expect(stats.annual_totals_by_currency).toEqual({
      TWD: 12000,
      USD: 150,
    });

    // Sorted by total_twd DESC
    expect(stats.instruments.map((i) => i.instrument_id)).toEqual([
      "inst_00878",
      "inst_vti",
    ]);
    const shareSum = stats.instruments.reduce((s, i) => s + i.share_percent, 0);
    expect(shareSum).toBeCloseTo(100, 6);

    // Items sorted newest first (date DESC, id DESC)
    expect(stats.items.map((i) => i.id)).toEqual([
      "div-pos2-300",
      "div-pos2-200",
      "div-pos1-100",
    ]);
    expect(stats.items[0].description).toBeNull();
    expect(stats.items[1].is_drip).toBe(true);
    expect(stats.items[2].description).toBe("Q1 配息");
  });

  it("retains historical dividends when holding/instrument is missing, separated by currency, and filters cross-year rows", () => {
    const rows: DividendTxRow[] = [
      {
        id: "div-old-1",
        date: "2026-04-10",
        amount: 500,
        currency: "TWD",
        exchange_rate: 1,
        description: null,
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos_gone",
        instrument_id: null,
        instrument_symbol: null,
        instrument_name: null,
        instrument_currency: null,
      },
      {
        id: "div-old-usd",
        date: "2026-05-10",
        amount: 100,
        currency: "USD",
        exchange_rate: 0.03125, // 3200 TWD
        description: null,
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos_gone_usd",
        instrument_id: null,
        instrument_symbol: null,
        instrument_name: null,
        instrument_currency: null,
      },
      // Cross-year row must be filtered out
      {
        id: "div-other-year",
        date: "2025-12-31",
        amount: 9999,
        currency: "TWD",
        exchange_rate: 1,
        description: null,
        kind: "dividend",
        is_deleted: 0,
        position_id: "pos_gone",
        instrument_id: null,
        instrument_symbol: null,
        instrument_name: null,
        instrument_currency: null,
      },
    ];

    const stats = aggregateDividendYearStats(2026, rows, new Set(), {});
    expect(stats.total_twd).toBe(3700);
    expect(stats.payout_count).toBe(2);
    expect(stats.instruments).toHaveLength(2);
    expect(stats.instruments[0]).toMatchObject({
      instrument_id: "__removed__:USD",
      label: "已移除標的",
      currency: "USD",
      total_native: 100,
      total_twd: 3200,
    });
    expect(stats.instruments[1]).toMatchObject({
      instrument_id: "__removed__:TWD",
      label: "已移除標的",
      currency: "TWD",
      total_native: 500,
      total_twd: 500,
    });
  });

  it("returns empty stats cleanly for empty year", () => {
    const stats = aggregateDividendYearStats(2026, [], new Set(), {});
    expect(stats).toEqual({
      year: 2026,
      total_twd: 0,
      cash_twd: 0,
      drip_twd: 0,
      payout_count: 0,
      cash_count: 0,
      drip_count: 0,
      month_totals_twd: {},
      totals_by_currency: {},
      annual_totals_by_currency: {},
      instruments: [],
      items: [],
    });
  });
});
