import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AMOUNTS_VISIBLE_KEY } from "@/shared/lib/displayMoney";
import type { DividendYearStatsResponse } from "@/shared/lib/useYearStatsQuery";
import { emptyDividendYearStats } from "@/shared/model/finance/dividendReport";
import { buildMonthsForYear } from "../report.types";
import { DividendReportPanel } from "./DividendReportPanel";

const SAMPLE_STATS: DividendYearStatsResponse = {
  year: 2026,
  total_twd: 240_000,
  cash_twd: 180_000,
  drip_twd: 60_000,
  payout_count: 3,
  cash_count: 2,
  drip_count: 1,
  month_totals_twd: {
    "2026-03": 140_000,
    "2026-06": 40_000,
    "2026-09": 60_000,
  },
  totals_by_currency: {
    TWD: { "2026-03": 140_000, "2026-06": 40_000 },
    USD: { "2026-09": 2_000 },
  },
  annual_totals_by_currency: {
    TWD: 180_000,
    USD: 2_000,
  },
  instruments: [
    {
      instrument_id: "inst_00878",
      label: "00878 國泰永續高股息",
      currency: "TWD",
      total_twd: 180_000,
      total_native: 180_000,
      cash_twd: 180_000,
      drip_twd: 0,
      payout_count: 2,
      share_percent: 75,
      month_twd: { "2026-03": 140_000, "2026-06": 40_000 },
      month_native: { "2026-03": 140_000, "2026-06": 40_000 },
    },
    {
      instrument_id: "inst_vti",
      label: "VTI Vanguard",
      currency: "USD",
      total_twd: 60_000,
      total_native: 2_000,
      cash_twd: 0,
      drip_twd: 60_000,
      payout_count: 1,
      share_percent: 25,
      month_twd: { "2026-09": 60_000 },
      month_native: { "2026-09": 2_000 },
    },
  ],
  items: [
    {
      id: "div-3",
      date: "2026-09-15",
      month: "2026-09",
      instrument_id: "inst_vti",
      instrument_label: "VTI Vanguard",
      currency: "USD",
      amount_native: 2_000,
      amount_twd: 60_000,
      is_drip: true,
      description: "Q3 DRIP",
    },
    {
      id: "div-2",
      date: "2026-06-15",
      month: "2026-06",
      instrument_id: "inst_00878",
      instrument_label: "00878 國泰永續高股息",
      currency: "TWD",
      amount_native: 40_000,
      amount_twd: 40_000,
      is_drip: false,
      description: null,
    },
    {
      id: "div-1",
      date: "2026-03-15",
      month: "2026-03",
      instrument_id: "inst_00878",
      instrument_label: "00878 國泰永續高股息",
      currency: "TWD",
      amount_native: 140_000,
      amount_twd: 140_000,
      is_drip: false,
      description: "Q1 配息",
    },
  ],
};

describe("DividendReportPanel", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("renders KPIs, 12-month calendar, instrument matrix/cards, coverage, and filters payout details on month click", async () => {
    const user = userEvent.setup();
    render(
      <DividendReportPanel
        year={2026}
        months={buildMonthsForYear(2026)}
        stats={SAMPLE_STATS}
        loading={false}
        error={null}
        yearExpenseMonths={[{ expense_twd: 40_000 }, { expense_twd: 40_000 }]}
        retirementMonthlyExpenseTwd={16_000}
        currentYear={2026}
        currentMonth={10}
      />,
    );

    // US1: Annual KPIs
    const kpiSection = screen.getByRole("region", { name: "年度配息摘要" });
    expect(within(kpiSection).getByText("NT$ 240,000")).toBeInTheDocument();
    expect(within(kpiSection).getByText("NT$ 20,000")).toBeInTheDocument();
    expect(within(kpiSection).getByText(/共 3 筆/)).toBeInTheDocument();

    // US3: Coverage (20,000 / 40,000 = 50.0%; 20,000 / 16,000 = 125.0% with 100% bar cap)
    const coverageSection = screen.getByRole("region", {
      name: "股息支出覆蓋率",
    });
    expect(within(coverageSection).getByText("50.0%")).toBeInTheDocument();
    expect(within(coverageSection).getByText("125.0%")).toBeInTheDocument();
    const bars = within(coverageSection).getAllByRole("progressbar");
    expect(bars[0]).toHaveAttribute("aria-valuenow", "50");
    expect(bars[1]).toHaveAttribute("aria-valuenow", "100");

    // US2: Instrument matrix & mobile cards
    const matrix = screen.getByTestId("dividend-instrument-matrix");
    expect(
      within(matrix).getByRole("columnheader", { name: "01月" }),
    ).toBeInTheDocument();
    expect(
      within(matrix).getByRole("columnheader", { name: "12月" }),
    ).toBeInTheDocument();
    expect(
      within(matrix).getByRole("columnheader", { name: "年度合計" }),
    ).toBeInTheDocument();
    expect(
      within(matrix).getByRole("columnheader", { name: "佔比" }),
    ).toBeInTheDocument();
    expect(within(matrix).queryByText("undefined月")).toBeNull();
    expect(
      within(matrix).getByText("00878 國泰永續高股息"),
    ).toBeInTheDocument();
    expect(within(matrix).getByText("75.0%")).toBeInTheDocument();
    expect(within(matrix).getByText("25.0%")).toBeInTheDocument();
    expect(
      screen.getByTestId("dividend-instrument-mobile-cards"),
    ).toBeInTheDocument();

    // US1: 12-month calendar click filter toggle
    const details = screen.getByRole("region", { name: "配息明細" });
    expect(within(details).getByText("配息明細（3 筆）")).toBeInTheDocument();

    const cal = screen.getByRole("region", { name: "2026 年股息月曆" });
    const sepBtn = within(cal).getByRole("button", { name: /9月/ });
    await user.click(sepBtn);
    expect(sepBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(details).getByText("2026-09 配息明細（1 筆）"),
    ).toBeInTheDocument();
    expect(within(details).getByText("Q3 DRIP")).toBeInTheDocument();
    expect(within(details).queryByText("Q1 配息")).not.toBeInTheDocument();

    await user.click(within(details).getByRole("button", { name: "全部月份" }));
    expect(within(details).getByText("配息明細（3 筆）")).toBeInTheDocument();
  });

  it("renders empty state when payout_count is 0", () => {
    render(
      <DividendReportPanel
        year={2025}
        months={buildMonthsForYear(2025)}
        stats={emptyDividendYearStats(2025)}
        loading={false}
        error={null}
        yearExpenseMonths={[]}
        retirementMonthlyExpenseTwd={null}
        currentYear={2026}
        currentMonth={10}
      />,
    );

    expect(screen.getByText("2025 年尚無配息紀錄")).toBeInTheDocument();
  });

  it("masks all monetary values when fin_tank_amounts_visible is 0 and shows — on missing expense baselines", () => {
    localStorage.setItem(AMOUNTS_VISIBLE_KEY, "0");
    render(
      <DividendReportPanel
        year={2026}
        months={buildMonthsForYear(2026)}
        stats={SAMPLE_STATS}
        loading={false}
        error={null}
        yearExpenseMonths={[]}
        retirementMonthlyExpenseTwd={0}
        currentYear={2026}
        currentMonth={10}
      />,
    );

    expect(screen.queryByText(/240,000/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/•••••/).length).toBeGreaterThan(0);

    const coverageSection = screen.getByRole("region", {
      name: "股息支出覆蓋率",
    });
    expect(within(coverageSection).getAllByText("—")).toHaveLength(2);
  });

  it("renders only the error alert when cold fetch fails with zero payouts", () => {
    render(
      <DividendReportPanel
        year={2026}
        months={buildMonthsForYear(2026)}
        stats={emptyDividendYearStats(2026)}
        loading={false}
        error="無法載入配息統計"
        yearExpenseMonths={[]}
        retirementMonthlyExpenseTwd={null}
        currentYear={2026}
        currentMonth={10}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("無法載入配息統計");
    expect(screen.queryByRole("region", { name: "年度配息摘要" })).toBeNull();
    expect(
      screen.queryByRole("region", { name: "2026 年股息月曆" }),
    ).toBeNull();
  });
});
