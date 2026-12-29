import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PersonalInvestMonthRow } from "@/features/month-report/lib/personalInvestMonthStats";
import InvestmentStatsTable from "@/features/month-report/ui/InvestmentStatsTable";

afterEach(() => {
  cleanup();
});

const months = ["2026.08", "2026.09"];

const rows: PersonalInvestMonthRow[] = [
  {
    instrumentId: "inst1",
    label: "0050 元大台灣50",
    monthSpend: { "2026.08": 6000, "2026.09": 0 },
    monthSell: { "2026.08": 2000, "2026.09": 1500 },
    monthNet: { "2026.08": 4000, "2026.09": -1500 },
  },
];

describe("InvestmentStatsTable", () => {
  it("renders net flow, buy/sell breakdown, and footer buy/sell/net totals", () => {
    render(
      <InvestmentStatsTable
        months={months}
        rows={rows}
        totalsByCurrency={{ TWD: { "2026.08": 6000, "2026.09": 0 } }}
        sellTotalsByCurrency={{ TWD: { "2026.08": 2000, "2026.09": 1500 } }}
        netTotalsByCurrency={{ TWD: { "2026.08": 4000, "2026.09": -1500 } }}
      />,
    );
    expect(screen.getByTestId("month-report-invest-stats")).toBeTruthy();
    const row = screen.getByTestId("month-report-invest-row");
    expect(within(row).getByText(/0050/)).toBeTruthy();
    expect(within(row).getByText(/4,000/)).toBeTruthy();
    expect(within(row).getByText(/買.*6,000.*賣.*2,000/)).toBeTruthy();
    expect(within(row).getByText(/-NT\$\s*1,500/)).toBeTruthy();
    expect(within(row).getByText(/賣出.*1,500/)).toBeTruthy();

    expect(
      within(screen.getByTestId("invest-footer-buy-TWD")).getByText(/6,000/),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("invest-footer-sell-TWD")).getByText(/2,000/),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("invest-footer-net-TWD")).getByText(/4,000/),
    ).toBeTruthy();
    expect(screen.queryByTestId("month-report-invest-stats-empty")).toBeNull();
  });

  it("shows empty state when no rows", () => {
    render(<InvestmentStatsTable months={months} rows={[]} />);
    expect(
      screen.getByTestId("month-report-invest-stats-empty"),
    ).toHaveTextContent("此年份尚無個人投資買賣紀錄");
    expect(screen.queryByTestId("month-report-invest-row")).toBeNull();
  });
});
