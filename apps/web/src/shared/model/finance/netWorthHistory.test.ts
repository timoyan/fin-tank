import { describe, expect, it } from "vitest";
import {
  computeAllocationShares,
  computeGrowthDelta,
  computePeriodSummary,
  computeTimelineCoords,
  filterSnapshotsByRange,
  hasAnyLoans,
  type NetWorthSnapshotRecord,
  shiftYearMonth,
} from "./netWorthHistory";

function snap(
  year_month: string,
  tanks_twd: number,
  portfolio_twd = 0,
  shared_books_twd = 0,
  loans_twd = 0,
  source: "auto" | "manual" = "auto",
): NetWorthSnapshotRecord {
  const total_twd = tanks_twd + portfolio_twd + shared_books_twd;
  return {
    year_month,
    tanks_twd,
    portfolio_twd,
    shared_books_twd,
    loans_twd,
    total_twd,
    net_after_loans_twd: total_twd - loans_twd,
    source,
    captured_at: 1796000000000,
  };
}

describe("netWorthHistory frontend model", () => {
  it("shifts year-month across year boundaries", () => {
    expect(shiftYearMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftYearMonth("2026-12", -5)).toBe("2026-07");
    expect(shiftYearMonth("2026-12", -11)).toBe("2026-01");
  });

  it("filters snapshots by 6m, 12m, and all", () => {
    const items = [
      snap("2025-11", 100),
      snap("2026-01", 200),
      snap("2026-07", 300),
      snap("2026-12", 400),
    ];
    expect(
      filterSnapshotsByRange(items, "6m", "2026-12").map((s) => s.year_month),
    ).toEqual(["2026-07", "2026-12"]);
    expect(
      filterSnapshotsByRange(items, "12m", "2026-12").map((s) => s.year_month),
    ).toEqual(["2026-01", "2026-07", "2026-12"]);
    expect(
      filterSnapshotsByRange(items, "all", "2026-12").map((s) => s.year_month),
    ).toEqual(["2025-11", "2026-01", "2026-07", "2026-12"]);
  });

  it("guards zero denominator in growth percentage", () => {
    expect(computeGrowthDelta(0, 5000)).toEqual({
      amount: 5000,
      percent: null,
    });
    expect(computeGrowthDelta(1000, 1250)).toEqual({
      amount: 250,
      percent: 25,
    });
    expect(computeGrowthDelta(-1000, -500)).toEqual({
      amount: 500,
      percent: 50,
    });
  });

  it("handles empty and single-point period summaries", () => {
    expect(computePeriodSummary([], false).latest).toBeNull();
    const one = computePeriodSummary([snap("2026-12", 1000)], false);
    expect(one.latestValue).toBe(1000);
    expect(one.momDelta).toBeNull();
    expect(one.periodDelta).toBeNull();
  });

  it("computes summary with and without deducting loans", () => {
    const items = [
      snap("2026-10", 500, 500, 0, 200),
      snap("2026-11", 600, 600, 0, 150),
      snap("2026-12", 700, 800, 0, 100),
    ];
    expect(hasAnyLoans(items)).toBe(true);
    expect(hasAnyLoans([snap("2026-12", 100, 0, 0, 0)])).toBe(false);

    const gross = computePeriodSummary(items, false);
    expect(gross.latestValue).toBe(1500);
    expect(gross.momDelta).toEqual({ amount: 300, percent: 25 });
    expect(gross.periodDelta).toEqual({ amount: 500, percent: 50 });

    const net = computePeriodSummary(items, true);
    expect(net.latestValue).toBe(1400);
    expect(net.momDelta?.amount).toBe(350);
    expect(net.periodDelta?.amount).toBe(600);
    expect(net.periodDelta?.percent).toBe(75);
  });

  it("computes allocation shares safely including all-zero snapshot", () => {
    expect(computeAllocationShares(snap("2026-12", 0, 0, 0, 0))).toMatchObject({
      positiveTotal: 0,
      tanksPct: 0,
      portfolioPct: 0,
      sharedBooksPct: 0,
    });
    const shares = computeAllocationShares(snap("2026-12", 500, 300, 200, 150));
    expect(shares.tanksPct).toBe(50);
    expect(shares.portfolioPct).toBe(30);
    expect(shares.sharedBooksPct).toBe(20);
    expect(shares.loans).toBe(150);
  });

  it("preserves calendar month gaps on X-axis and handles single point & negative Y", () => {
    const dims = {
      width: 600,
      height: 200,
      padLeft: 50,
      padRight: 50,
      padTop: 20,
      padBottom: 20,
    };

    // Single point centered
    const single = computeTimelineCoords([snap("2026-12", 1000)], false, dims);
    expect(single.points).toHaveLength(1);
    expect(single.points[0].x).toBe(300);
    expect(single.areaPath).toBe("");

    // Gap between 2026-01 (index 0) and 2026-03 (index 2) vs 2026-04 (index 3)
    const gapped = computeTimelineCoords(
      [
        snap("2026-01", 100, 0, 0, 500), // net -400
        snap("2026-03", 200, 0, 0, 100), // net +100
        snap("2026-04", 300, 0, 0, 100), // net +200
      ],
      true,
      dims,
    );
    expect(gapped.hasNegative).toBe(true);
    expect(gapped.points[0].x).toBeCloseTo(50, 1);
    expect(gapped.points[2].x).toBeCloseTo(550, 1);
    // 2/3 of 500px = 333.33 -> 50 + 333.33 = 383.33
    expect(gapped.points[1].x).toBeCloseTo(50 + (2 / 3) * 500, 1);
    // Zero baseline lies strictly inside plot area
    expect(gapped.zeroY).toBeGreaterThan(dims.padTop);
    expect(gapped.zeroY).toBeLessThan(dims.height - dims.padBottom);
  });
});
