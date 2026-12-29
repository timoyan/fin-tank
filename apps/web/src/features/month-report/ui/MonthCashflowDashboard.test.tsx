import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GroupConfig } from "../report.types";
import { MonthCashflowDashboard } from "./MonthCashflowDashboard";

describe("MonthCashflowDashboard", () => {
  const dummyGroups: GroupConfig[] = [
    {
      groupName: "薪資收入",
      subGroups: [{ id: "cat_sal", name: "薪水", isSummary: false }],
    },
    {
      groupName: "餐飲開銷",
      subGroups: [{ id: "cat_food", name: "早餐", isSummary: false }],
    },
    {
      groupName: "水電費",
      subGroups: [{ id: "cat_utility", name: "電費", isSummary: false }],
    },
  ];

  const dummyMonths = [
    "2026.01",
    "2026.02",
    "2026.03",
    "2026.04",
    "2026.05",
    "2026.06",
    "2026.07",
    "2026.08",
    "2026.09",
    "2026.10",
    "2026.11",
    "2026.12",
  ];

  const dummyProjections = {
    "2026.01": {
      cat_sal: 80000,
      cat_food: -25000,
      cat_utility: -5000,
    },
    "2026.02": {
      cat_sal: 80000,
      cat_food: -30000,
      cat_utility: -6000,
    },
  };

  it("starts collapsed with title-row summary and no layout body", () => {
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
      />,
    );

    expect(screen.getByText("2026 年收支走勢看板")).toBeInTheDocument();
    expect(screen.getByTestId("toggle-dashboard-expand")).toHaveTextContent(
      "展開看板",
    );
    expect(
      screen.queryByTestId("cashflow-dashboard-layout"),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("month-cashflow-dashboard")).getByText(
        /NT\$ 160,000/,
      ),
    ).toBeInTheDocument();
  });

  it("renders KPI cards, bar chart, and breakdown bar in expanded view", () => {
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
        defaultExpanded
      />,
    );

    expect(screen.getByText("2026 年收支走勢看板")).toBeInTheDocument();
    expect(screen.getByTestId("dashboard-kpi-income")).toHaveTextContent(
      "NT$ 160,000",
    );
    expect(screen.getByTestId("dashboard-kpi-expense")).toHaveTextContent(
      "NT$ 66,000",
    );
    expect(screen.getByTestId("dashboard-kpi-net")).toHaveTextContent(
      "NT$ +94,000",
    );
    expect(
      screen.getByTestId("dashboard-kpi-broad-savings-rate"),
    ).toHaveTextContent("58.8%");
    expect(
      screen.getByTestId("dashboard-kpi-liquidity-savings-rate"),
    ).toHaveTextContent("58.8%");

    const layout = screen.getByTestId("cashflow-dashboard-layout");
    expect(layout).toHaveClass("ft-cashflow-dashboard-layout");
    expect(screen.getByTestId("cashflow-dashboard-kpis")).toHaveClass(
      "ft-cashflow-dashboard-kpis",
    );
    expect(screen.getByTestId("cashflow-dashboard-bars")).toHaveClass(
      "ft-cashflow-dashboard-bars",
    );
    expect(screen.getByTestId("cashflow-dashboard-share")).toHaveClass(
      "ft-cashflow-dashboard-share",
    );

    expect(screen.getByTestId("cashflow-bar-chart")).toBeInTheDocument();
    expect(screen.getByTestId("expense-breakdown-bar")).toBeInTheDocument();
  });

  it("toggles collapse and expand when clicking toggle button", () => {
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
      />,
    );

    const toggleBtn = screen.getByTestId("toggle-dashboard-expand");
    expect(toggleBtn).toHaveTextContent("展開看板");
    expect(
      screen.queryByTestId("cashflow-dashboard-layout"),
    ).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("收起看板");
    expect(screen.getByTestId("cashflow-dashboard-layout")).toBeInTheDocument();
    expect(screen.getByTestId("cashflow-bar-chart")).toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("展開看板");
    expect(
      screen.queryByTestId("cashflow-dashboard-layout"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("cashflow-bar-chart")).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId("month-cashflow-dashboard")).getByText(
        /NT\$ 160,000/,
      ),
    ).toBeInTheDocument();
  });

  it("triggers onSelectMonth when clicking month bar", () => {
    const handleSelectMonth = vi.fn();
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
        onSelectMonth={handleSelectMonth}
        defaultExpanded
      />,
    );

    const monthJan = screen.getByTestId("bar-month-2026.01");
    fireEvent.click(monthJan);
    expect(handleSelectMonth).toHaveBeenCalledWith("2026.01");
  });

  it("handles zero/empty state without errors", () => {
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={{}}
        groupsConfig={dummyGroups}
        reportYear={2026}
        defaultExpanded
      />,
    );

    expect(screen.getByTestId("dashboard-kpi-income")).toHaveTextContent(
      "NT$ 0",
    );
    expect(screen.getByTestId("dashboard-kpi-expense")).toHaveTextContent(
      "NT$ 0",
    );
    expect(screen.getByTestId("dashboard-kpi-net")).toHaveTextContent("NT$ 0");
    expect(screen.getByTestId("expense-breakdown-bar")).toHaveTextContent(
      "尚無支出紀錄",
    );
  });

  it("uses danger colour on net KPI when year expense exceeds income", () => {
    render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={{
          "2026.01": {
            cat_sal: 80000,
            cat_food: -200000,
            cat_utility: -5000,
          },
        }}
        groupsConfig={dummyGroups}
        reportYear={2026}
        defaultExpanded
      />,
    );

    const netKpi = screen.getByTestId("dashboard-kpi-net");
    expect(netKpi).toHaveTextContent("NT$ -125,000");
    expect(netKpi.style.color).toBe("var(--ft-danger-rose)");
  });

  it("toggles yearly/selected-month savings breakdown and shows dual savings in bar tooltip", () => {
    const { rerender } = render(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
        dualSavingsContext={{
          mortgagePrincipalCategoryIds: new Set(),
          voluntaryPensionCategoryIds: new Set(),
          fallbackMonthlyVoluntaryPensionTwd: 2_000,
          investNetTwdByMonth: { "2026.01": 10_000 },
        }}
        defaultExpanded
      />,
    );

    const toggle = screen.getByTestId("dashboard-savings-breakdown-toggle");
    expect(toggle).toHaveTextContent("2026 年儲蓄拆解");
    expect(
      screen.queryByTestId("dashboard-savings-breakdown"),
    ).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent("收起儲蓄拆解");
    const breakdown = screen.getByTestId("dashboard-savings-breakdown");
    expect(breakdown).toHaveTextContent("2026 年儲蓄拆解");
    expect(breakdown).toHaveTextContent("(退休設定估算)");

    const janBar = screen.getByTestId("bar-month-2026.01");
    expect(janBar.textContent).toContain("廣義儲蓄率:");
    expect(janBar.textContent).toContain("流動性儲蓄率:");

    rerender(
      <MonthCashflowDashboard
        months={dummyMonths}
        projections={dummyProjections}
        groupsConfig={dummyGroups}
        reportYear={2026}
        selectedMonth="2026.01"
        dualSavingsContext={{
          mortgagePrincipalCategoryIds: new Set(),
          voluntaryPensionCategoryIds: new Set(),
          fallbackMonthlyVoluntaryPensionTwd: 2_000,
          investNetTwdByMonth: { "2026.01": 10_000 },
        }}
        defaultExpanded
      />,
    );

    expect(
      screen.getByTestId("dashboard-savings-breakdown-toggle"),
    ).toHaveTextContent("收起儲蓄拆解");
    expect(screen.getByTestId("dashboard-savings-breakdown")).toHaveTextContent(
      "1月 儲蓄拆解",
    );
  });
});
