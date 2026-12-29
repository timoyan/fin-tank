import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupConfig } from "@/features/month-report/report.types";
import LedgerTable from "@/features/month-report/ui/LedgerTable";
import type { CategoryItem } from "@/shared/model/finance/types";

const months = ["2026.08"];

const groupsConfig: GroupConfig[] = [
  {
    groupName: "娛樂",
    subGroups: [
      { id: "netflix", name: "Netflix" },
      { id: "youtube", name: "Youtube" },
      {
        id: "summary-娛樂",
        name: "*合計",
        isSummary: true,
        formula: (d) => (d.netflix || 0) + (d.youtube || 0),
      },
    ],
  },
  {
    groupName: "餐飲",
    subGroups: [
      { id: "lunch", name: "午餐" },
      {
        id: "summary-餐飲",
        name: "*合計",
        isSummary: true,
        formula: (d) => d.lunch || 0,
      },
    ],
  },
];

const projections = {
  "2026.08": {
    netflix: -420,
    youtube: -1671,
    lunch: -200,
  },
};

const categories: CategoryItem[] = [
  {
    id: "netflix",
    name: "Netflix",
    type: "expense",
    group_id: "g1",
    updated_at: 0,
    is_deleted: 0,
  },
  {
    id: "youtube",
    name: "Youtube",
    type: "expense",
    group_id: "g1",
    updated_at: 0,
    is_deleted: 0,
  },
  {
    id: "lunch",
    name: "午餐",
    type: "expense",
    group_id: "g2",
    updated_at: 0,
    is_deleted: 0,
  },
];

afterEach(() => {
  cleanup();
});

describe("LedgerTable collapse / group totals", () => {
  it("shows group month totals, hides children and *合計 by default", () => {
    render(
      <LedgerTable
        groupsConfig={groupsConfig}
        months={months}
        projections={projections}
        categories={categories}
        expandedGroupKeys={new Set()}
        onToggleGroup={() => {}}
      />,
    );

    expect(screen.getByText("娛樂")).toBeTruthy();
    expect(screen.queryByText("Netflix")).toBeNull();
    expect(screen.queryByText("Youtube")).toBeNull();
    expect(screen.queryByText("*合計")).toBeNull();

    const groupRows = screen.getAllByTestId("month-report-group-row");
    expect(groupRows).toHaveLength(2);
    const entertainmentRow = groupRows[0];
    expect(entertainmentRow).toBeTruthy();
    if (!entertainmentRow) return;
    // formatMoney for -2091 → includes 2,091
    expect(within(entertainmentRow).getByText(/2,091/)).toBeTruthy();
    expect(entertainmentRow).toHaveAttribute("data-group-name", "娛樂");

    const monthTotals = screen.getByTestId("month-report-month-totals");
    expect(within(monthTotals).getByText("當月結餘 (淨收入)")).toBeTruthy();
    expect(screen.getByText("總收入")).toBeTruthy();
    expect(screen.getByText("總支出")).toBeTruthy();
    expect(screen.getByText("廣義儲蓄率")).toBeTruthy();
    expect(screen.getByText("流動性儲蓄率")).toBeTruthy();
    expect(screen.queryByText("合計")).toBeNull();
    // 娛樂 -2091 + 餐飲 -200 = -2291；無收入 → 雙儲蓄率皆為 -
    expect(within(monthTotals).getByText(/2,291/)).toBeTruthy();
    expect(
      within(screen.getByTestId("month-report-month-broad-savings")).getByText(
        "-",
      ),
    ).toBeTruthy();
    expect(
      within(
        screen.getByTestId("month-report-month-liquidity-savings"),
      ).getByText("-"),
    ).toBeTruthy();
  });

  it("renders dual savings rates and 4-component tooltip when dualSavingsContext is provided", () => {
    const dualGroups: GroupConfig[] = [
      {
        groupName: "薪資",
        subGroups: [{ id: "salary", name: "本薪" }],
      },
      {
        groupName: "居住",
        subGroups: [{ id: "mortgage_p", name: "房貸本金" }],
      },
    ];
    const dualProjections = {
      "2026.08": {
        salary: 100_000,
        mortgage_p: -20_000,
      },
    };
    render(
      <LedgerTable
        groupsConfig={dualGroups}
        months={months}
        projections={dualProjections}
        categories={categories}
        dualSavingsContext={{
          mortgagePrincipalCategoryIds: new Set(["mortgage_p"]),
          voluntaryPensionCategoryIds: new Set(),
          fallbackMonthlyVoluntaryPensionTwd: 0,
          investNetTwdByMonth: { "2026.08": 15_000 },
        }}
      />,
    );

    const broadRow = screen.getByTestId("month-report-month-broad-savings");
    const liquidityRow = screen.getByTestId(
      "month-report-month-liquidity-savings",
    );
    // 現金留存 = 80,000 - 15,000 = 65,000；流動性 = 80,000 (80.0%)；廣義 = 100,000 (100.0%)
    expect(within(broadRow).getByText("100.0%")).toBeTruthy();
    expect(within(liquidityRow).getByText("80.0%")).toBeTruthy();
    const cellWithTooltip = within(broadRow).getByText("100.0%");
    expect(cellWithTooltip.getAttribute("title")).toContain("現金留存");
    expect(cellWithTooltip.getAttribute("title")).toContain("股票／基金淨投入");
    expect(cellWithTooltip.getAttribute("title")).toContain("房貸本金");
    expect(cellWithTooltip.getAttribute("title")).toContain("勞退自提");
  });

  it("toggles a single group on row click without affecting others", async () => {
    const user = userEvent.setup();
    let keys = new Set<string>();
    const onToggle = vi.fn((name: string) => {
      const next = new Set(keys);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      keys = next;
      rerender(
        <LedgerTable
          groupsConfig={groupsConfig}
          months={months}
          projections={projections}
          categories={categories}
          expandedGroupKeys={keys}
          onToggleGroup={onToggle}
        />,
      );
    });

    const { rerender } = render(
      <LedgerTable
        groupsConfig={groupsConfig}
        months={months}
        projections={projections}
        categories={categories}
        expandedGroupKeys={keys}
        onToggleGroup={onToggle}
      />,
    );

    const rows = screen.getAllByTestId("month-report-group-row");
    const first = rows[0];
    expect(first).toBeTruthy();
    if (!first) return;
    await user.click(first);
    expect(onToggle).toHaveBeenCalledWith("娛樂");
    expect(screen.getByText("Netflix")).toBeTruthy();
    expect(screen.queryByText("午餐")).toBeNull();
    expect(screen.queryByText("*合計")).toBeNull();

    const rowsAgain = screen.getAllByTestId("month-report-group-row");
    const firstAgain = rowsAgain[0];
    expect(firstAgain).toBeTruthy();
    if (!firstAgain) return;
    await user.click(firstAgain);
    expect(screen.queryByText("Netflix")).toBeNull();
  });

  it("keeps five footer rows (including 投資損益) and shows savings '-' for an empty month", () => {
    render(
      <LedgerTable
        groupsConfig={[
          ...groupsConfig,
          {
            groupName: "投資",
            subGroups: [{ id: "inv_loss", name: "已實現虧損" }],
          },
        ]}
        months={["2026.08", "2026.09"]}
        projections={{
          "2026.08": {
            ...projections["2026.08"],
            inv_loss: -9000,
          },
        }}
        categories={categories}
        expandedGroupKeys={new Set()}
        onToggleGroup={() => {}}
      />,
    );

    expect(screen.getByTestId("month-report-month-totals")).toBeTruthy();
    expect(screen.getByTestId("month-report-month-income")).toBeTruthy();
    const expenseRow = screen.getByTestId("month-report-month-expense");
    expect(within(expenseRow).getByText(/2,291/)).toBeTruthy();
    const investRow = screen.getByTestId("month-report-month-invest-pnl");
    expect(within(investRow).getByText("投資損益")).toBeTruthy();
    expect(within(investRow).getByText(/9,000/)).toBeTruthy();
    const broadSavings = screen.getByTestId("month-report-month-broad-savings");
    const broadSavingsCells = within(broadSavings).getAllByRole("cell");
    // 標籤 + 8 月（僅支出）+ 9 月（空）→ 兩格皆 -
    expect(broadSavingsCells).toHaveLength(3);
    expect(broadSavingsCells[1]?.textContent).toBe("-");
    expect(broadSavingsCells[2]?.textContent).toBe("-");

    const liquiditySavings = screen.getByTestId(
      "month-report-month-liquidity-savings",
    );
    const liquiditySavingsCells = within(liquiditySavings).getAllByRole("cell");
    expect(liquiditySavingsCells).toHaveLength(3);
    expect(liquiditySavingsCells[1]?.textContent).toBe("-");
    expect(liquiditySavingsCells[2]?.textContent).toBe("-");
  });

  it("renders expand-all button in table header when provided", async () => {
    const user = userEvent.setup();
    const handleExpandAll = vi.fn();

    render(
      <LedgerTable
        groupsConfig={groupsConfig}
        months={months}
        projections={projections}
        categories={categories}
        expandedGroupKeys={new Set()}
        onToggleGroup={() => {}}
        expandCollapseLabel="全部展開"
        onExpandCollapseAll={handleExpandAll}
      />,
    );

    const btn = screen.getByTestId("month-report-expand-all");
    expect(btn).toHaveTextContent("全部展開");
    await user.click(btn);
    expect(handleExpandAll).toHaveBeenCalledTimes(1);
  });
});
