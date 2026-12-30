// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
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
    value: { total: 100000, tanks: 100000, portfolio: 0, sharedBooks: 0 },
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
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cash-1",
          name: "Wallet",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 50000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    await act(async () => {
      await i18n.changeLanguage("en");
    });

    renderWithProviders(<DashboardWorkspace onRecord={() => {}} />);

    const enHeader = screen.getByRole("banner");
    expect(
      within(enHeader).getByText("Personal Net Worth"),
    ).toBeInTheDocument();
    expect(within(enHeader).getByText("Income")).toBeInTheDocument();
    expect(within(enHeader).getByText("Expenses")).toBeInTheDocument();
    expect(within(enHeader).getByText("Balance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();
    expect(screen.getByText("Tanks")).toBeInTheDocument();
    const enStrip = screen.getByRole("region", { name: "Tanks" });
    expect(within(enStrip).getByText("Cash")).toBeInTheDocument();
    expect(screen.getByText("Monthly Activity")).toBeInTheDocument();
    expect(screen.getByText("No transactions this month")).toBeInTheDocument();
    expect(screen.getByText("Monthly Expense Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Shared")).toBeInTheDocument();
    expect(screen.getByText("Excluded from tanks")).toBeInTheDocument();
    expect(screen.getByText("No active shared items")).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    const zhHeader = screen.getByRole("banner");
    expect(within(zhHeader).getByText("個人淨資產")).toBeInTheDocument();
    expect(within(zhHeader).getByText("收入")).toBeInTheDocument();
    expect(within(zhHeader).getByText("支出")).toBeInTheDocument();
    expect(within(zhHeader).getByText("結餘")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "記帳" })).toBeInTheDocument();
    expect(screen.getByText("水箱水位")).toBeInTheDocument();
    const zhStrip = screen.getByRole("region", { name: "水箱水位" });
    expect(within(zhStrip).getByText("現金")).toBeInTheDocument();
    expect(screen.getByText("本月交易流水")).toBeInTheDocument();
    expect(screen.getByText("本月尚無交易")).toBeInTheDocument();
    expect(screen.getByText("本月支出分類")).toBeInTheDocument();
    expect(screen.getByText("不進水箱")).toBeInTheDocument();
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
