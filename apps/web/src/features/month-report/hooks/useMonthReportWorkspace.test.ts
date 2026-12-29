import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFinanceStore } from "@/shared/model/finance/store";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import {
  createDefaultRetirementPlan,
  type SystemState,
} from "@/shared/model/finance/types";
import {
  investStatsFromApi,
  projectionsFromYearStats,
  useMonthReportWorkspace,
  type YearStatsResponse,
} from "./useMonthReportWorkspace";

function wrapperFor() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

const get = vi.fn();
const syncStatusRef = { current: "synced" as "synced" | "offline" | "syncing" };

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    syncStatus: syncStatusRef.current,
    isOnline: true,
    user: null,
    logout: () => {},
    triggerSync: () => {},
    isMobile: false,
  }),
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function yearPayload(year: number, categoryAmount = -100): YearStatsResponse {
  return {
    year,
    months: Array.from({ length: 12 }, (_, i) => {
      const month = `${year}-${String(i + 1).padStart(2, "0")}`;
      const isMarch = i === 2;
      return {
        month,
        income_twd: 0,
        expense_twd: isMarch ? Math.abs(categoryAmount) : 0,
        net_twd: isMarch ? categoryAmount : 0,
        by_category: isMarch
          ? [{ category_id: "c1", amount_twd: categoryAmount }]
          : [],
      };
    }),
  };
}

function investPayload(year: number) {
  return {
    year,
    instruments: [
      {
        instrument_id: "inst1",
        label: "AAA Alpha",
        month_spend_twd: { [`${year}-03`]: 1000 },
      },
    ],
    totals_by_currency: {
      TWD: { [`${year}-03`]: 1000 },
    },
  };
}

function mockYearSuccess() {
  get.mockImplementation((path: unknown) => {
    const p = String(path);
    const yearMatch = /year=(\d+)/.exec(p);
    const year = yearMatch ? Number(yearMatch[1]) : 2024;
    if (p.includes("invest-year")) {
      return jsonChain(investPayload(year));
    }
    return jsonChain(yearPayload(year));
  });
}

function baseState(patch: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [],
    tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })),
    groups: [{ id: "g1", name: "娛樂", is_deleted: 0, updated_at: 1 }],
    categories: [
      {
        id: "c1",
        group_id: "g1",
        name: "Netflix",
        type: "expense",
        updated_at: 1,
        is_deleted: 0,
      },
    ],
    transactions: [
      {
        id: "t1",
        date: "2024-03-15",
        amount: -100,
        category_id: "c1",
        source_funding_id: "cash",
        dest_funding_id: null,
        description: null,
        currency: "TWD",
        exchange_rate: 1,
        is_deleted: 0,
        updated_at: 1,
      },
    ],
    schedules: [],
    instruments: [],
    positions: [],
    loans: [],
    loanRatePeriods: [],
    ledgers: [],
    ledgerCategories: [],
    ledgerCategoryTemplates: [],
    ledgerExpenses: [],
    ledgerMembers: [],
    ledgerParticipants: [],
    portfolioBooks: [],
    portfolioMembers: [],
    portfolioParticipants: [],
    portfolioCapitalEvents: [],
    rates: { rates: { TWD: 1 }, updated_at: 1 },
    bankBillPayments: [],
    retirementPlans: [],
    retirementExternalAssets: [],
    retirementCashflowEvents: [],
    last_sync_time: 0,
    ...patch,
  };
}

describe("investStatsFromApi", () => {
  it("maps instrument spend/sell/net and currency totals to YYYY.MM keys", () => {
    const mapped = investStatsFromApi({
      year: 2026,
      instruments: [
        {
          instrument_id: "i1",
          label: "Fund",
          month_spend_twd: { "2026-01": 50, "2026-02": 10 },
          month_sell_twd: { "2026-01": 20 },
          month_net_twd: { "2026-01": 30, "2026-02": 10 },
        },
      ],
      totals_by_currency: { TWD: { "2026-01": 50 }, USD: { "2026-02": 1 } },
      sell_totals_by_currency: { TWD: { "2026-01": 20 } },
      net_totals_by_currency: {
        TWD: { "2026-01": 30 },
        USD: { "2026-02": 1 },
      },
    });
    expect(mapped.investRows[0]).toEqual({
      instrumentId: "i1",
      label: "Fund",
      monthSpend: { "2026.01": 50, "2026.02": 10 },
      monthSell: { "2026.01": 20 },
      monthNet: { "2026.01": 30, "2026.02": 10 },
    });
    expect(mapped.investmentTotalsByCurrency.TWD["2026.01"]).toBe(50);
    expect(mapped.investmentSellTotalsByCurrency.TWD["2026.01"]).toBe(20);
    expect(mapped.investmentNetTotalsByCurrency.TWD["2026.01"]).toBe(30);
    expect(mapped.investmentTotalsByCurrency.USD["2026.02"]).toBe(1);
    expect(mapped.investmentNetTotalsByCurrency.USD["2026.02"]).toBe(1);
  });
});

describe("projectionsFromYearStats", () => {
  it("maps YYYY-MM months and by_category into YYYY.MM projection keys", () => {
    const mapped = projectionsFromYearStats({
      year: 2026,
      months: [
        {
          month: "2026-01-15",
          income_twd: 0,
          expense_twd: 50,
          net_twd: -50,
          by_category: [{ category_id: "c1", amount_twd: -50 }],
        },
        {
          month: "2026-02",
          income_twd: 100,
          expense_twd: 0,
          net_twd: 100,
          by_category: [{ category_id: "c2", amount_twd: 100 }],
        },
      ],
    });
    expect(mapped["2026.01"]?.c1).toBe(-50);
    expect(mapped["2026.02"]?.c2).toBe(100);
  });

  it("last duplicate category_id in a month wins", () => {
    const mapped = projectionsFromYearStats({
      year: 2026,
      months: [
        {
          month: "2026-03",
          income_twd: 0,
          expense_twd: 30,
          net_twd: -30,
          by_category: [
            { category_id: "c1", amount_twd: -10 },
            { category_id: "c1", amount_twd: -30 },
          ],
        },
      ],
    });
    expect(mapped["2026.03"]?.c1).toBe(-30);
  });
});

describe("useMonthReportWorkspace", () => {
  beforeEach(() => {
    syncStatusRef.current = "synced";
    get.mockReset();
    mockYearSuccess();
    useFinanceStore.getState().importState(baseState());
  });

  it("defaults report year from latest transaction year", async () => {
    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });
    expect(result.current.reportYear).toBe(2024);
    expect(result.current.months[0]).toBe("2024.01");
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith("stats/year?year=2024");
    });
  });

  it("clears expanded groups when report year changes", async () => {
    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => expect(result.current.statsLoading).toBe(false));

    act(() => {
      result.current.toggleGroup("娛樂");
    });
    expect(result.current.expandedGroupKeys.has("娛樂")).toBe(true);

    act(() => {
      result.current.setReportYearOverride(2023);
    });
    expect(result.current.expandedGroupKeys.size).toBe(0);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith("stats/year?year=2023");
    });
  });

  it("loads projections from GET /api/stats/year", async () => {
    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(result.current.statsLoading).toBe(false);
      expect(result.current.projections["2024.03"]?.c1).toBe(-100);
    });
    expect(result.current.statsError).toBeNull();
  });

  it("loads invest rows from GET /api/stats/invest-year", async () => {
    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(result.current.investStatsLoading).toBe(false);
      expect(result.current.investRows[0]?.instrumentId).toBe("inst1");
      expect(result.current.investRows[0]?.monthSpend["2024.03"]).toBe(1000);
      expect(result.current.investmentTotalsByCurrency.TWD["2024.03"]).toBe(
        1000,
      );
    });
    expect(get).toHaveBeenCalledWith("stats/invest-year?year=2024");
    expect(result.current.investStatsError).toBeNull();
  });

  it("keeps last-good projections when API fails", async () => {
    // Product choice: on year-switch failure we keep prior-year cells (e.g. 2024.03)
    // while reportYear becomes 2025 and statsError is set — UI must show the error banner.
    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(result.current.projections["2024.03"]?.c1).toBe(-100);
    });

    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("invest-year")) {
        return jsonChain(investPayload(2025));
      }
      return {
        json: vi.fn().mockRejectedValue(new Error("network")),
      };
    });

    act(() => {
      result.current.setReportYearOverride(2025);
    });

    await waitFor(() => {
      expect(result.current.statsLoading).toBe(false);
      expect(result.current.statsError).toBe("無法載入月度統計");
    });
    expect(result.current.reportYear).toBe(2025);
    expect(result.current.projections["2024.03"]?.c1).toBe(-100);
  });

  it("assembles dualSavingsContext from merged loans, retirementPlans, categories, and investRows", async () => {
    syncStatusRef.current = "offline";
    useFinanceStore.setState(
      baseState({
        categories: [
          {
            id: "c_mort_p",
            group_id: "g1",
            name: "房貸本金",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_car_p",
            group_id: "g1",
            name: "車貸本金",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "c_pension",
            group_id: "g1",
            name: "勞退自提",
            type: "expense",
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        loans: [
          {
            id: "loan_m",
            name: "房貸",
            kind: "mortgage",
            currency: "TWD",
            original_principal: 5_000_000,
            balance: 4_500_000,
            payment_amount: 25_000,
            term_months: 240,
            payment_day: 5,
            debit_funding_id: "cash",
            interest_category_id: "c_int",
            principal_category_id: "c_mort_p",
            fee_category_id: null,
            start_date: "2024-01-01",
            end_date: "2044-01-01",
            grace_end_date: null,
            debit_from_date: "2024-01-01",
            status: "open",
            note: null,
            updated_at: 1,
            is_deleted: 0,
          },
          {
            id: "loan_c",
            name: "信貸",
            kind: "personal_credit",
            currency: "TWD",
            original_principal: 500_000,
            balance: 300_000,
            payment_amount: 10_000,
            term_months: 60,
            payment_day: 10,
            debit_funding_id: "cash",
            interest_category_id: "c_int",
            principal_category_id: "c_car_p",
            fee_category_id: null,
            start_date: "2024-01-01",
            end_date: "2029-01-01",
            grace_end_date: null,
            debit_from_date: "2024-01-01",
            status: "open",
            note: null,
            updated_at: 1,
            is_deleted: 0,
          },
        ],
        retirementPlans: [
          {
            ...createDefaultRetirementPlan(1),
            labor_pension: {
              enabled: true,
              currentBalance: 0,
              balanceAsOfDate: "",
              monthlySalary: 80_000,
              employerRatePct: 6,
              voluntaryRatePct: 6,
              expectedReturnPct: 4,
              futureContributeYears: 10,
              claimAge: 60,
              payoutMode: "monthly",
              annuityYears: 20,
              manualMonthlyOverride: null,
            },
          },
        ],
      }),
    );

    const { result } = renderHook(() => useMonthReportWorkspace(), {
      wrapper: wrapperFor(),
    });

    await waitFor(() => {
      expect(result.current.investStatsLoading).toBe(false);
    });

    const ctx = result.current.dualSavingsContext;
    expect(ctx.mortgagePrincipalCategoryIds.has("c_mort_p")).toBe(true);
    expect(ctx.mortgagePrincipalCategoryIds.has("c_car_p")).toBe(false);
    expect(ctx.voluntaryPensionCategoryIds.has("c_pension")).toBe(true);
    expect(ctx.fallbackMonthlyVoluntaryPensionTwd).toBe(4_800);
    expect(ctx.investNetTwdByMonth).toEqual({ "2024.03": 1000 });
  });
});
