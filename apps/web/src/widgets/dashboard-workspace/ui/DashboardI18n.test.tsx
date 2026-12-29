// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import DashboardWorkspace from "./DashboardWorkspace";
import { RecentTxList } from "./RecentTxList";

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({ user: null, syncStatus: "idle" }),
}));

vi.mock("@/shared/lib/useYearStatsQuery", () => ({
  useYearStatsQuery: () => ({
    value: { monthIncome: 50000, monthExpense: -12000 },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/shared/lib/useNetWorthQuery", () => ({
  useNetWorthQuery: () => ({
    value: { total: 100000, tanks: 100000, invest: 0 },
    loading: false,
    error: null,
  }),
}));

vi.mock("@/shared/lib/usePersonalGetQuery", () => ({
  usePersonalGetQuery: () => ({
    value: { recentCashTx: [], recentInvestTx: [] },
    loading: false,
    error: null,
  }),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Dashboard i18n", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders DashboardWorkspace in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    renderWithProviders(<DashboardWorkspace onRecord={() => {}} />);

    expect(screen.getByText("Income")).toBeInTheDocument();
    expect(screen.getByText("Expenses")).toBeInTheDocument();
    expect(screen.getByText("Balance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();
    expect(screen.getByText("Monthly Activity")).toBeInTheDocument();
    expect(screen.getByText("No transactions this month")).toBeInTheDocument();
    expect(screen.getByText("Shared")).toBeInTheDocument();
    expect(screen.getByText("No active shared items")).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("收入")).toBeInTheDocument();
    expect(screen.getByText("支出")).toBeInTheDocument();
    expect(screen.getByText("結餘")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "記帳" })).toBeInTheDocument();
    expect(screen.getByText("本月流水")).toBeInTheDocument();
    expect(screen.getByText("本月尚無交易")).toBeInTheDocument();
    expect(screen.getByText("尚無進行中的共享")).toBeInTheDocument();
  });

  it("localizes uncategorized fallback in RecentTxList", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    const items = [
      {
        id: "tx-1",
        date: "2026-12-01",
        amount: -100,
        currency: "TWD",
        description: "Coffee",
      },
    ];
    render(
      <RecentTxList items={items} categoryName={new Map()} emptyText="" />,
    );
    expect(screen.getByText("Uncategorized")).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(screen.getByText("未分類")).toBeInTheDocument();
  });
});
