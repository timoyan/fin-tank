import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PortfolioCapitalEventLedger } from "./PortfolioCapitalEventLedger";
import { PortfolioCapitalMonthlyStats } from "./PortfolioCapitalMonthlyStats";
import { PortfolioCapitalSection } from "./PortfolioCapitalSection";
import { PortfolioCapitalYearTables } from "./PortfolioCapitalYearTables";

describe("PortfolioCapitalSection (Mobile & Desktop)", () => {
  afterEach(() => {
    cleanup();
  });

  const mockRows = [
    {
      id: "ev-1",
      book_id: "book-1",
      date: "2026-08-01",
      kind: "contribute" as const,
      amount: 10000,
      currency: "TWD",
      created_by: "user-1",
      member_user_id: "user-1",
      participant_id: null,
      note: "初始資本",
      is_deleted: 0,
      created_at: 1,
      updated_at: 1,
    },
  ];

  const mockMonthResult = {
    partyKeys: ["m:user-1"],
    rows: [
      {
        month: "2026.08",
        parties: new Map([
          [
            "m:user-1",
            {
              pnl: 0,
              netCw: 10000,
              equity: 10000,
            },
          ],
        ]),
      },
    ],
  };

  const mockPartyOptions = [{ key: "m:user-1", label: "成員1" }];

  it("renders tabs and switches between details and monthly stats on mobile", async () => {
    const user = userEvent.setup();
    render(
      <PortfolioCapitalSection
        rows={mockRows}
        partyMonthResult={mockMonthResult}
        partyOptions={mockPartyOptions}
        bookCcy="TWD"
        isMobile={true}
        labelForEvent={() => "成員1"}
      />,
    );

    expect(screen.getByRole("tab", { name: "明細" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "月統計" })).toBeDefined();
    expect(screen.getByText("初始資本")).toBeDefined();

    // Switch to monthly tab
    await user.click(screen.getByRole("tab", { name: "月統計" }));
    expect(screen.getByText("2026.08")).toBeDefined();
    expect(screen.getByText("成員1")).toBeDefined();
    expect(screen.getByText("月盈虧:")).toBeDefined();
    expect(screen.getByText("增減資:")).toBeDefined();
  });

  it("renders PortfolioCapitalYearTables in mobile card mode without table element", () => {
    const mockYearViews = [
      {
        partyKey: "m:user-1",
        label: "Tester",
        member_user_id: "user-1",
        participant_id: null,
        years: [
          {
            year: 2026,
            opening: 78309.79,
            contribute: 0,
            withdraw: 0,
            netCw: 0,
            capital: 78309.79,
            invested: 78309.79,
            pnl: 15338.68,
            equity: 93648.47,
            returnPct: 19.59,
          },
        ],
      },
    ];

    const { rerender } = render(
      <PortfolioCapitalYearTables
        yearViews={mockYearViews}
        bookCcy="USD"
        isMobile={true}
      />,
    );

    // In mobile mode, card view is used, no table element rendered
    expect(screen.getByText("Tester")).toBeDefined();
    expect(screen.getByText("2026 年")).toBeDefined();
    expect(screen.getByText("+19.59%")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();

    // In desktop mode, table is rendered
    rerender(
      <PortfolioCapitalYearTables
        yearViews={mockYearViews}
        bookCcy="USD"
        isMobile={false}
      />,
    );
    expect(screen.getByRole("table")).toBeDefined();
  });

  it("renders PortfolioCapitalMonthlyStats in mobile card mode without table and desktop mode with table", () => {
    const { rerender } = render(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={mockMonthResult}
        partyOptions={mockPartyOptions}
        bookCcy="TWD"
        isMobile={true}
      />,
    );

    // In mobile mode, card view is used, no table element rendered
    expect(screen.getByText("2026.08")).toBeDefined();
    expect(screen.getByText("成員1")).toBeDefined();
    expect(screen.getByText("月盈虧:")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();

    // In desktop mode, table is rendered
    rerender(
      <PortfolioCapitalMonthlyStats
        partyMonthResult={mockMonthResult}
        partyOptions={mockPartyOptions}
        bookCcy="TWD"
        isMobile={false}
      />,
    );
    expect(screen.getByRole("table")).toBeDefined();
    expect(screen.getByText("月份")).toBeDefined();
  });

  it("renders PortfolioCapitalEventLedger in mobile card mode without table and desktop mode with table", () => {
    const { rerender } = render(
      <PortfolioCapitalEventLedger
        rows={mockRows}
        bookCcy="TWD"
        isMobile={true}
        labelForEvent={() => "成員1"}
      />,
    );

    // In mobile mode, card view is used, no table element rendered
    expect(screen.getByText("2026-08-01")).toBeDefined();
    expect(screen.getByText("成員1")).toBeDefined();
    expect(screen.getByText("增資")).toBeDefined();
    expect(screen.getByText("初始資本")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();

    // In desktop mode, table is rendered
    rerender(
      <PortfolioCapitalEventLedger
        rows={mockRows}
        bookCcy="TWD"
        isMobile={false}
        labelForEvent={() => "成員1"}
      />,
    );
    expect(screen.getByRole("table")).toBeDefined();
    expect(screen.getByText("對象")).toBeDefined();
  });
});
