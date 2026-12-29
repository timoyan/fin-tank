// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import LedgerToolbar from "./LedgerToolbar";
import { MonthCashflowDashboard } from "./MonthCashflowDashboard";

describe("Month Report i18n", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders LedgerToolbar in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    render(
      <LedgerToolbar
        variant="report"
        reportYear={2026}
        onReportYearChange={vi.fn()}
        onExportCSV={vi.fn()}
        onClose={vi.fn()}
        expandCollapseLabel="Expand all"
        onExpandCollapseAll={vi.fn()}
      />,
    );

    expect(screen.getByText("📊 Reports")).toBeInTheDocument();
    expect(screen.getByText("📥 Export CSV")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Previous year" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Next year" }),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("📊 統計")).toBeInTheDocument();
    expect(screen.getByText("📥 匯出 CSV")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "前一年" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下一年" })).toBeInTheDocument();
  });

  it("renders MonthCashflowDashboard in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    render(
      <MonthCashflowDashboard
        months={["2026.01", "2026.02"]}
        projections={{}}
        groupsConfig={[]}
        reportYear={2026}
        defaultExpanded
      />,
    );

    expect(screen.getByText("2026 Cashflow Overview")).toBeInTheDocument();
    expect(screen.getByText("Annual Net Balance")).toBeInTheDocument();
    expect(screen.getByText("Annual Income")).toBeInTheDocument();
    expect(screen.getByText("Annual Expenses")).toBeInTheDocument();
    expect(screen.getByText("Broad Savings Rate")).toBeInTheDocument();
    expect(screen.getByText("Liquidity Savings Rate")).toBeInTheDocument();
    expect(screen.getByText("Jan")).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("2026 年收支走勢看板")).toBeInTheDocument();
    expect(screen.getByText("年度總結餘")).toBeInTheDocument();
    expect(screen.getByText("年度總收入")).toBeInTheDocument();
    expect(screen.getByText("年度總支出")).toBeInTheDocument();
    expect(screen.getByText("廣義儲蓄率")).toBeInTheDocument();
    expect(screen.getByText("流動性儲蓄率")).toBeInTheDocument();
    expect(screen.getByText("1月")).toBeInTheDocument();
  });
});
