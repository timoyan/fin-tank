// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import DashboardWorkspace from "./DashboardWorkspace";

const mockMonthStats = vi.fn();
const mockNetWorth = vi.fn();
const mockRecent = vi.fn();
const mockFundingLoading = vi.fn(() => false);
const mockUseApp = vi.fn(() => ({
  user: null as { id: string } | null,
  syncStatus: "idle",
}));
const mockSharedReadsEnabled = vi.fn(() => false);
const mockSharedLedgersLoading = vi.fn(() => false);
const mockSharedBooksLoading = vi.fn(() => false);

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => mockUseApp(),
}));

vi.mock("@/shared/lib/useSharedReadQuery", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/shared/lib/useSharedReadQuery")>();
  return {
    ...actual,
    useSharedReadsEnabled: (hasUser: boolean) => {
      const enabled = actual.useSharedReadsEnabled(hasUser);
      return mockSharedReadsEnabled() ? hasUser : enabled;
    },
    useMergedSharedLedgers: (
      fallback: Parameters<typeof actual.useMergedSharedLedgers>[0],
      enabled: Parameters<typeof actual.useMergedSharedLedgers>[1],
    ) => {
      const res = actual.useMergedSharedLedgers(fallback, enabled);
      return mockSharedLedgersLoading() ? { ...res, loading: true } : res;
    },
    useMergedSharedPortfolioBooks: (
      fallback: Parameters<typeof actual.useMergedSharedPortfolioBooks>[0],
      enabled: Parameters<typeof actual.useMergedSharedPortfolioBooks>[1],
    ) => {
      const res = actual.useMergedSharedPortfolioBooks(fallback, enabled);
      return mockSharedBooksLoading() ? { ...res, loading: true } : res;
    },
  };
});

vi.mock("@/shared/lib/useYearStatsQuery", () => ({
  useYearStatsQuery: () => mockMonthStats(),
}));

vi.mock("@/shared/lib/useNetWorthQuery", () => ({
  useNetWorthQuery: () => mockNetWorth(),
}));

vi.mock("@/shared/lib/usePersonalGetQuery", () => ({
  usePersonalGetQuery: () => mockRecent(),
}));

vi.mock("@/shared/lib/usePersonalCatalogQuery", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/shared/lib/usePersonalCatalogQuery")
    >();
  return {
    ...actual,
    useMergedFundingLocations: (
      fallback: Parameters<typeof actual.useMergedFundingLocations>[0],
      enabled: Parameters<typeof actual.useMergedFundingLocations>[1],
    ) => {
      const res = actual.useMergedFundingLocations(fallback, enabled);
      return mockFundingLoading() ? { ...res, loading: true } : res;
    },
  };
});

function todayMonthKey(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
}

function renderWorkspace(onRecord = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    onRecord,
    ...render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardWorkspace onRecord={onRecord} />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

describe("DashboardWorkspace", () => {
  beforeEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    setPersonalReadsReady(true);

    mockMonthStats.mockReturnValue({
      value: { monthIncome: 80000, monthExpense: -25000 },
      loading: false,
      error: null,
    });
    mockNetWorth.mockReturnValue({
      value: {
        tanks: 150000,
        portfolio: 50000,
        sharedBooks: 30000,
        total: 230000,
      },
      loading: false,
      error: null,
    });
    mockRecent.mockReturnValue({
      value: { recentCashTx: [], recentInvestTx: [] },
      loading: false,
      error: null,
    });
    mockFundingLoading.mockReturnValue(false);
    mockUseApp.mockReturnValue({ user: null, syncStatus: "idle" });
    mockSharedReadsEnabled.mockReturnValue(false);
    mockSharedLedgersLoading.mockReturnValue(false);
    mockSharedBooksLoading.mockReturnValue(false);

    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [],
      categories: [],
      groups: [],
      transactions: [],
    });
  });

  afterEach(async () => {
    setPersonalReadsReady(false);
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders skeletons while initial reads are pending and empty state once ready", () => {
    setPersonalReadsReady(false);
    mockRecent.mockReturnValue({
      value: { recentCashTx: [], recentInvestTx: [] },
      loading: true,
      error: null,
    });
    const { rerender } = renderWorkspace();
    expect(screen.getByTestId("tanks-skeleton")).toBeInTheDocument();
    expect(screen.getByTestId("activity-skeleton")).toBeInTheDocument();
    expect(screen.getByTestId("breakdown-skeleton")).toBeInTheDocument();
    expect(screen.queryByText("No active tanks yet")).not.toBeInTheDocument();

    act(() => {
      setPersonalReadsReady(true);
    });
    mockRecent.mockReturnValue({
      value: { recentCashTx: [], recentInvestTx: [] },
      loading: false,
      error: null,
    });
    mockFundingLoading.mockReturnValue(false);
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <DashboardWorkspace onRecord={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("tanks-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("activity-skeleton")).not.toBeInTheDocument();
    expect(screen.queryByTestId("breakdown-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("No active tanks yet")).toBeInTheDocument();
  });

  it("renders shared skeleton only when user is present and shared reads are loading or syncing", () => {
    const { rerender } = renderWorkspace();
    expect(screen.queryByTestId("shared-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("No active shared items")).toBeInTheDocument();

    // Cold boot: user present, sharedReadsEnabled false, syncStatus syncing -> skeleton
    act(() => {
      setPersonalReadsReady(false);
    });
    mockUseApp.mockReturnValue({ user: { id: "u1" }, syncStatus: "syncing" });
    mockSharedReadsEnabled.mockReturnValue(false);
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <DashboardWorkspace onRecord={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("shared-skeleton")).toBeInTheDocument();
    expect(
      screen.queryByText("No active shared items"),
    ).not.toBeInTheDocument();

    // Synced store-only render (sharedReadsEnabled false) -> empty copy immediately
    mockUseApp.mockReturnValue({ user: { id: "u1" }, syncStatus: "synced" });
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <DashboardWorkspace onRecord={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("shared-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("No active shared items")).toBeInTheDocument();

    // Active fetch: sharedReadsEnabled true and query loading -> skeleton
    act(() => {
      setPersonalReadsReady(true);
    });
    mockUseApp.mockReturnValue({ user: { id: "u1" }, syncStatus: "idle" });
    mockSharedReadsEnabled.mockReturnValue(true);
    mockSharedLedgersLoading.mockReturnValue(true);
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <DashboardWorkspace onRecord={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("shared-skeleton")).toBeInTheDocument();
    expect(
      screen.queryByText("No active shared items"),
    ).not.toBeInTheDocument();

    mockSharedLedgersLoading.mockReturnValue(false);
    mockSharedBooksLoading.mockReturnValue(false);
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <DashboardWorkspace onRecord={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("shared-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("No active shared items")).toBeInTheDocument();
  });

  it("keeps tanks skeleton visible while readsReady is true and funding query is still loading", () => {
    setPersonalReadsReady(true);
    mockFundingLoading.mockReturnValue(true);
    renderWorkspace();
    expect(screen.getByTestId("tanks-skeleton")).toBeInTheDocument();
    expect(screen.queryByText("No active tanks yet")).not.toBeInTheDocument();
  });

  it("renders pulse KPIs, personal net worth including shared portfolio equity, and triggers Record", () => {
    const { onRecord } = renderWorkspace();

    expect(screen.getByText("Personal Net Worth")).toBeInTheDocument();
    expect(screen.getByText("NT$ 230,000")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Tanks NT$ 150,000 + Holdings NT$ 50,000 + Shared NT$ 30,000",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Excludes shared ledgers & loans"),
    ).toBeInTheDocument();

    expect(screen.getByText("Excluded from tanks")).toBeInTheDocument();
    expect(screen.getByText("No active tanks yet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("omits shared portfolio equity from breakdown when sharedBooks is zero", () => {
    mockNetWorth.mockReturnValue({
      value: {
        tanks: 150000,
        portfolio: 50000,
        sharedBooks: 0,
        total: 200000,
      },
      loading: false,
      error: null,
    });

    renderWorkspace();

    expect(screen.getByText("Personal Net Worth")).toBeInTheDocument();
    expect(screen.getByText("NT$ 200,000")).toBeInTheDocument();
    expect(
      screen.getByText("Tanks NT$ 150,000 + Holdings NT$ 50,000"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\+ Shared/)).not.toBeInTheDocument();
  });

  it("excludes credit_card tanks and shows 4 asset tanks by default with expand/collapse when > 4", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "a1",
          name: "Main Checking",
          kind: "bank_account",
          bank_id: null,
          currency: "TWD",
          balance: 100000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "a2",
          name: "Savings",
          kind: "bank_account",
          bank_id: null,
          currency: "TWD",
          balance: 50000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "a3",
          name: "Wallet",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 10000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "a4",
          name: "Pocket",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 3000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "a5",
          name: "Spare",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 2000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cc1",
          name: "Cube Card",
          kind: "credit_card",
          bank_id: null,
          currency: "TWD",
          balance: -8000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    renderWorkspace();

    const strip = screen.getByRole("region", { name: "Tanks" });
    expect(within(strip).queryByText("Cube Card")).not.toBeInTheDocument();
    expect(within(strip).getByText("Main Checking")).toBeInTheDocument();
    expect(within(strip).getByText("Savings")).toBeInTheDocument();
    expect(within(strip).getByText("Wallet")).toBeInTheDocument();
    expect(within(strip).getByText("Pocket")).toBeInTheDocument();
    expect(within(strip).queryByText("Spare")).not.toBeInTheDocument();

    const toggle = within(strip).getByRole("button", {
      name: "Show all (5)",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(within(strip).getByText("Spare")).toBeInTheDocument();
    expect(within(strip).queryByText("Cube Card")).not.toBeInTheDocument();

    const collapse = within(strip).getByRole("button", { name: "Show less" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(collapse);
    expect(within(strip).queryByText("Spare")).not.toBeInTheDocument();
  });

  it("renders empty state with no expand toggle when only credit_card tanks exist", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cc1",
          name: "Cube Card",
          kind: "credit_card",
          bank_id: null,
          currency: "TWD",
          balance: -8000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cc2",
          name: "Backup Card",
          kind: "credit_card",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    renderWorkspace();

    const strip = screen.getByRole("region", { name: "Tanks" });
    expect(within(strip).getByText("No active tanks yet")).toBeInTheDocument();
    expect(within(strip).queryByText("Cube Card")).not.toBeInTheDocument();
    expect(within(strip).queryByText("Backup Card")).not.toBeInTheDocument();
    expect(within(strip).queryByRole("button")).not.toBeInTheDocument();
  });

  it("filters monthly activity across All, Expense, Income, and Investment tabs and renders expense breakdown", () => {
    const ym = todayMonthKey();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cash-1",
          name: "Main Cash",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 50000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      groups: [{ id: "g1", name: "Daily", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "c-food",
          name: "Dining",
          type: "expense",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "c-salary",
          name: "Salary",
          type: "income",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "tx-exp",
          date: `${ym}-05`,
          category_id: "c-food",
          amount: -1200,
          source_funding_id: "cash-1",
          dest_funding_id: null,
          description: "Team Lunch",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "cash",
        },
        {
          id: "tx-inc",
          date: `${ym}-01`,
          category_id: "c-salary",
          amount: 80000,
          source_funding_id: "cash-1",
          dest_funding_id: null,
          description: "Monthly Pay",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "cash",
        },
      ],
    });
    mockRecent.mockReturnValue({
      value: {
        recentCashTx: [],
        recentInvestTx: [
          {
            id: "tx-inv",
            date: `${ym}-08`,
            kindLabel: "Buy",
            instrumentLabel: "0050",
            quantity: 5,
            amount: -10000,
            currency: "TWD",
          },
        ],
      },
      loading: false,
      error: null,
    });

    renderWorkspace();

    const activity = screen.getByRole("region", { name: "Monthly Activity" });
    expect(within(activity).getByText("Team Lunch")).toBeInTheDocument();
    expect(within(activity).getByText("Monthly Pay")).toBeInTheDocument();
    expect(within(activity).getByText("Buy 0050")).toBeInTheDocument();
    expect(within(activity).getAllByText("Main Cash").length).toBeGreaterThan(
      0,
    );

    // Filter: Expense
    fireEvent.click(within(activity).getByRole("tab", { name: "Expense" }));
    expect(within(activity).getByText("Team Lunch")).toBeInTheDocument();
    expect(within(activity).queryByText("Monthly Pay")).not.toBeInTheDocument();
    expect(within(activity).queryByText("Buy 0050")).not.toBeInTheDocument();

    // Filter: Income
    fireEvent.click(within(activity).getByRole("tab", { name: "Income" }));
    expect(within(activity).getByText("Monthly Pay")).toBeInTheDocument();
    expect(within(activity).queryByText("Team Lunch")).not.toBeInTheDocument();

    // Filter: Investment
    fireEvent.click(within(activity).getByRole("tab", { name: "Investment" }));
    expect(within(activity).getByText("Buy 0050")).toBeInTheDocument();
    expect(within(activity).queryByText("Team Lunch")).not.toBeInTheDocument();

    // Expense breakdown card
    const breakdown = screen.getByRole("region", {
      name: "Monthly Expense Breakdown",
    });
    expect(within(breakdown).getByText("Daily - Dining")).toBeInTheDocument();
    expect(within(breakdown).getByText("100%")).toBeInTheDocument();
  });

  it("displays inline error alerts when stats or net worth queries fail", () => {
    mockMonthStats.mockReturnValue({
      value: { monthIncome: 0, monthExpense: 0 },
      loading: false,
      error: "Unable to load monthly income and expenses",
    });
    mockNetWorth.mockReturnValue({
      value: { tanks: 0, portfolio: 0, sharedBooks: 0, total: 0 },
      loading: false,
      error: "Unable to load net worth",
    });

    renderWorkspace();
    const alerts = screen.getAllByRole("alert");
    expect(alerts.map((el) => el.textContent)).toContain(
      "Unable to load monthly income and expenses",
    );
    expect(alerts.map((el) => el.textContent)).toContain(
      "Unable to load net worth",
    );
  });

  it("renders bank name prefix for same-named tanks across different banks and plain name for bankless tanks", () => {
    const ym = todayMonthKey();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "bank-a",
          name: "Cathay",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "bank-b",
          name: "Esun",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "t1",
          name: "Checking",
          kind: "bank_account",
          bank_id: "bank-a",
          currency: "TWD",
          balance: 50000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t2",
          name: "Checking",
          kind: "bank_account",
          bank_id: "bank-b",
          currency: "TWD",
          balance: 30000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t3",
          name: "Wallet",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 5000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      groups: [{ id: "g1", name: "Daily", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "c-food",
          name: "Dining",
          type: "expense",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "tx-bank-a",
          date: `${ym}-12`,
          category_id: "c-food",
          amount: -250,
          source_funding_id: "t1",
          dest_funding_id: null,
          description: "Brunch",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "cash",
        },
      ],
    });

    renderWorkspace();

    const strip = screen.getByRole("region", { name: "Tanks" });
    expect(within(strip).getByText("Cathay · Checking")).toBeInTheDocument();
    expect(within(strip).getByText("Esun · Checking")).toBeInTheDocument();
    expect(within(strip).getByText("Wallet")).toBeInTheDocument();

    const activity = screen.getByRole("region", { name: "Monthly Activity" });
    expect(within(activity).getByText("Brunch")).toBeInTheDocument();
    expect(
      within(activity).getAllByText("Cathay · Checking").length,
    ).toBeGreaterThan(0);
  });
});
