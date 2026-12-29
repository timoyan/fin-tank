import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { setLocale } from "@/shared/i18n";
import { PortfolioCapitalMonthlyStats } from "./PortfolioCapitalMonthlyStats";

afterEach(() => {
  cleanup();
});

const multiPartyResult = {
  partyKeys: ["m:a", "m:b"],
  rows: [
    {
      month: "2026-08",
      parties: new Map([
        ["m:a", { pnl: 100, netCw: 0, equity: 100 }],
        ["m:b", { pnl: -30, netCw: 0, equity: -30 }],
      ]),
    },
  ],
};

const zeroPnlResult = {
  partyKeys: ["m:a"],
  rows: [
    {
      month: "2026-08",
      parties: new Map([["m:a", { pnl: 0, netCw: 10000, equity: 10000 }]]),
    },
  ],
};

const partyOptions = [
  { key: "m:a", label: "Alice" },
  { key: "m:b", label: "Bob" },
];

describe("PortfolioCapitalMonthlyStats — 月盈虧合計", () => {
  it("desktop: 月份右側表頭為月盈虧合計，列值為各方 pnl 之和", () => {
    render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={multiPartyResult}
        partyOptions={partyOptions}
        bookCcy="TWD"
        isMobile={false}
      />,
    );

    const table = screen.getByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[0]?.textContent).toContain("月份");
    expect(headers[1]?.textContent).toContain("月盈虧合計");
    expect(headers[2]?.textContent).toContain("Alice 月盈虧");

    const totalCell = screen.getByTestId("month-pnl-total-2026-08");
    expect(totalCell.textContent).toMatch(/\+?70/);
  });

  it("mobile: 月份標題列右側顯示月盈虧合計與金額", () => {
    render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={multiPartyResult}
        partyOptions={partyOptions}
        bookCcy="TWD"
        isMobile={true}
      />,
    );

    expect(screen.queryByRole("table")).toBeNull();
    const header = screen.getByTestId("month-pnl-total-header-2026-08");
    expect(within(header).getByText("月盈虧合計")).toBeTruthy();
    expect(header.textContent).toMatch(/\+?70/);
    expect(screen.getAllByText("月盈虧:").length).toBeGreaterThan(0);
  });

  it("empty rows shows 尚無流水", () => {
    render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={{ partyKeys: [], rows: [] }}
        partyOptions={[]}
        bookCcy="TWD"
        isMobile={false}
      />,
    );
    expect(screen.getByText("尚無流水。")).toBeTruthy();
  });

  it("desktop and mobile show 0 for zero total without dropping label", () => {
    const { rerender } = render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={zeroPnlResult}
        partyOptions={[{ key: "m:a", label: "Alice" }]}
        bookCcy="TWD"
        isMobile={false}
      />,
    );
    expect(screen.getByText("月盈虧合計")).toBeTruthy();
    expect(screen.getByTestId("month-pnl-total-2026-08").textContent).toMatch(
      /0/,
    );

    rerender(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={zeroPnlResult}
        partyOptions={[{ key: "m:a", label: "Alice" }]}
        bookCcy="TWD"
        isMobile={true}
      />,
    );
    const header = screen.getByTestId("month-pnl-total-header-2026-08");
    expect(within(header).getByText("月盈虧合計")).toBeTruthy();
    expect(header.textContent).toMatch(/0/);
  });

  it("switches table headers live to en while preserving party names verbatim", async () => {
    render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={multiPartyResult}
        partyOptions={partyOptions}
        bookCcy="TWD"
        isMobile={false}
      />,
    );

    expect(screen.getByText("月盈虧合計")).toBeTruthy();

    await act(async () => {
      await setLocale("en");
    });

    const table = screen.getByRole("table");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[0]?.textContent).toContain("Month");
    expect(headers[1]?.textContent).toContain("Monthly P&L total");
    expect(headers[2]?.textContent).toContain("Alice Monthly P&L");
  });
});
