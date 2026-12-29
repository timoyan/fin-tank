import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AMOUNTS_VISIBLE_KEY } from "@/shared/lib/displayMoney";
import {
  computeDividendCoverage,
  emptyDividendYearStats,
} from "@/shared/model/finance/dividendReport";
import { DividendCoverageSummaryCard } from "./DividendCoverageSummaryCard";

describe("DividendCoverageSummaryCard", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("displays >100% coverage ratio with 100%-capped progress bar", () => {
    const coverage = computeDividendCoverage({
      stats: { ...emptyDividendYearStats(2026), total_twd: 600_000 },
      retirementMonthlyExpenseTwd: 40_000,
      currentYear: 2026,
      currentMonth: 10,
    });

    render(<DividendCoverageSummaryCard coverage={coverage} />);
    expect(screen.getByText("125.0%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "100",
    );
    expect(screen.getByText(/NT\$ 600,000/)).toBeInTheDocument();
  });

  it("shows gentle empty dividend guidance when total_twd is 0", () => {
    const coverage = computeDividendCoverage({
      stats: emptyDividendYearStats(2026),
      retirementMonthlyExpenseTwd: 40_000,
      currentYear: 2026,
      currentMonth: 10,
    });

    render(<DividendCoverageSummaryCard coverage={coverage} />);
    expect(screen.getByText("0.0%")).toBeInTheDocument();
    expect(screen.getByText(/本年度尚無配息紀錄/)).toBeInTheDocument();
  });

  it("shows — and setup prompt when retirement target expense is <= 0", () => {
    const coverage = computeDividendCoverage({
      stats: { ...emptyDividendYearStats(2026), total_twd: 120_000 },
      retirementMonthlyExpenseTwd: 0,
      currentYear: 2026,
      currentMonth: 10,
    });

    render(<DividendCoverageSummaryCard coverage={coverage} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText(/設定退休目標月生活費/)).toBeInTheDocument();
  });

  it("masks monetary amounts when fin_tank_amounts_visible is 0", () => {
    localStorage.setItem(AMOUNTS_VISIBLE_KEY, "0");
    const coverage = computeDividendCoverage({
      stats: { ...emptyDividendYearStats(2026), total_twd: 120_000 },
      retirementMonthlyExpenseTwd: 40_000,
      currentYear: 2026,
      currentMonth: 10,
    });

    render(<DividendCoverageSummaryCard coverage={coverage} />);
    expect(screen.queryByText(/120,000/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/•••••/).length).toBeGreaterThan(0);
  });
});
