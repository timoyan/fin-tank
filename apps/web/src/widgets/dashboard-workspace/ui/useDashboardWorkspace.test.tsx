import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  type DashboardRecentResponse,
  formatSharedHoldingAmount,
  kpisFromYearStats,
  useDashboardWorkspace,
} from "./useDashboardWorkspace";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", email: "a@b.com", nickname: "測", created_at: 1 },
    isMobile: false,
    isTouch: false,
    isOnline: true,
    wsLive: false,
    logout: vi.fn(),
    syncStatus: "synced" as const,
    triggerSync: vi.fn(),
  }),
}));

function todayDashMonth(): string {
  const n = new Date();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  return `${n.getFullYear()}-${m}`;
}

function yearStatsPayload(
  year: number,
  yyyymm: string,
  income: number,
  expense: number,
) {
  return {
    year,
    months: Array.from({ length: 12 }, (_, i) => {
      const month = `${year}-${String(i + 1).padStart(2, "0")}`;
      const isTarget = month === yyyymm;
      return {
        month,
        income_twd: isTarget ? income : 0,
        expense_twd: isTarget ? expense : 0,
        net_twd: isTarget ? income - expense : 0,
        by_category: [],
      };
    }),
  };
}

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function recentPayload(
  cash: DashboardRecentResponse["cash"] = [],
  invest: DashboardRecentResponse["invest"] = [],
): DashboardRecentResponse {
  return { cash, invest };
}

function mockDashboardApis(
  yearPayload: ReturnType<typeof yearStatsPayload>,
  recent: DashboardRecentResponse = recentPayload(),
  netWorth: {
    tanks: number;
    portfolio: number;
    shared_books: number;
    total: number;
  } = { tanks: 0, portfolio: 0, shared_books: 0, total: 0 },
) {
  get.mockImplementation((path: unknown) => {
    const p = String(path);
    if (p.includes("stats/recent")) return jsonChain(recent);
    if (p.includes("stats/net-worth")) return jsonChain(netWorth);
    if (p === "ledgers" || p === "portfolio-books") {
      return jsonChain({ ledgers: [], portfolioBooks: [] });
    }
    if (p.includes("/expenses") || p.includes("/capital-events")) {
      return jsonChain({ expenses: [], portfolioCapitalEvents: [] });
    }
    if (p.includes("/members") || p.includes("/participants")) {
      return jsonChain({ members: [], participants: [] });
    }
    if (p.includes("/categories") || p === "categories") {
      return jsonChain({ groups: [], categories: [], ledgerCategories: [] });
    }
    return jsonChain(yearPayload);
  });
}

function cashTx(over: {
  id: string;
  date?: string;
  amount?: number;
  description?: string;
  kind?: "cash" | "buy" | "sell" | "dividend";
  category_id?: string;
}) {
  return {
    id: over.id,
    date: over.date || `${todayDashMonth()}-10`,
    category_id: over.category_id || "c-exp",
    amount: over.amount ?? -100,
    source_funding_id: "cash",
    dest_funding_id: null,
    description: over.description ?? null,
    currency: "TWD" as const,
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: over.kind || ("cash" as const),
  };
}

describe("formatSharedHoldingAmount", () => {
  it("formats TWD and missing FX placeholder", () => {
    expect(formatSharedHoldingAmount(100, 100, "TWD")).toMatch(/100/);
    expect(formatSharedHoldingAmount(10, null, "USD")).toContain("台幣暫無");
    expect(formatSharedHoldingAmount(10, 325, "USD")).toMatch(/325/);
  });
});

describe("kpisFromYearStats", () => {
  it("maps income and negates expense for Dashboard convention", () => {
    const y = new Date().getFullYear();
    const ym = todayDashMonth();
    const kpis = kpisFromYearStats(yearStatsPayload(y, ym, 5000, 800), ym);
    expect(kpis.monthIncome).toBe(5000);
    expect(kpis.monthExpense).toBe(-800);
  });

  it("uses 0 not -0 when expense is zero", () => {
    const y = new Date().getFullYear();
    const ym = todayDashMonth();
    const kpis = kpisFromYearStats(yearStatsPayload(y, ym, 100, 0), ym);
    expect(Object.is(kpis.monthExpense, -0)).toBe(false);
    expect(kpis.monthExpense).toBe(0);
  });

  it("tolerates missing months or non-finite API amounts", () => {
    const ym = todayDashMonth();
    expect(kpisFromYearStats({ year: 2026, months: [] }, ym)).toEqual({
      monthIncome: 0,
      monthExpense: 0,
    });
    expect(
      kpisFromYearStats(
        {
          year: 2026,
          months: [
            {
              month: ym,
              income_twd: Number.NaN,
              expense_twd: Number.POSITIVE_INFINITY,
              net_twd: 0,
            },
          ],
        },
        ym,
      ),
    ).toEqual({ monthIncome: 0, monthExpense: 0 });
  });
});

function withQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useDashboardWorkspace", () => {
  beforeEach(() => {
    get.mockReset();
    const y = new Date().getFullYear();
    mockDashboardApis(yearStatsPayload(y, todayDashMonth(), 0, 0));
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "cash",
          name: "現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 0,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "c-inc",
          name: "薪資",
          type: "income",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "c-exp",
          name: "餐飲",
          type: "expense",
          group_id: "g1",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      groups: [
        {
          id: "g1",
          name: "日常",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [],
      ledgers: [],
      ledgerExpenses: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioCapitalEvents: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("loads month income/expense from GET /api/stats/year (not local txs)", async () => {
    const month = todayDashMonth();
    const y = new Date().getFullYear();
    // Local txs deliberately disagree with API — KPIs must follow API.
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      transactions: [
        cashTx({
          id: "inc1",
          kind: "cash",
          category_id: "c-inc",
          amount: 1,
          date: `${month}-01`,
          description: "薪水",
        }),
      ],
      instruments: [
        {
          id: "inst1",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 600,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos1",
          instrument_id: "inst1",
          quantity: 10,
          cost_basis: 5000,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    mockDashboardApis(yearStatsPayload(y, month, 5000, 800), recentPayload(), {
      tanks: 100,
      portfolio: 6000,
      shared_books: 0,
      total: 6100,
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.monthStatsLoading).toBe(false);
      expect(result.current.netWorthLoading).toBe(false);
      expect(result.current.monthIncome).toBe(5000);
      expect(result.current.monthExpense).toBe(-800);
    });
    expect(
      get.mock.calls.some((c) => String(c[0]).includes(`stats/year?year=${y}`)),
    ).toBe(true);
    expect(
      get.mock.calls.some((c) => String(c[0]).includes("stats/net-worth")),
    ).toBe(true);
    expect(result.current.netWorthParts.portfolio).toBe(6000);
    expect(result.current.netWorth).toBe(6100);
  });

  it("lists recent cash and invest rows from GET /api/stats/recent", async () => {
    const y = new Date().getFullYear();
    mockDashboardApis(
      yearStatsPayload(y, todayDashMonth(), 0, 0),
      recentPayload(),
    );

    const empty = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(empty.result.current.recentStatsLoading).toBe(false);
    });
    expect(empty.result.current.recentCashTx).toHaveLength(0);
    expect(empty.result.current.recentInvestTx).toHaveLength(0);
    empty.unmount();

    mockDashboardApis(
      yearStatsPayload(y, todayDashMonth(), 0, 0),
      recentPayload(
        [
          {
            id: "cash1",
            date: "2026-08-10",
            amount: -80,
            currency: "TWD",
            category_id: "c-exp",
            category_name: "餐飲",
            description: "午餐",
            kind: "cash",
          },
        ],
        [
          {
            id: "buy1",
            date: "2026-08-09",
            amount: -1000,
            currency: "TWD",
            kind: "buy",
            kind_label: "買入",
            instrument_label: "0050 元大台灣50",
            quantity: 10,
          },
        ],
      ),
    );

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.recentStatsLoading).toBe(false);
      expect(result.current.recentCashTx).toHaveLength(1);
      expect(result.current.recentCashTx[0]?.amount).toBe(-80);
      expect(result.current.recentInvestTx).toHaveLength(1);
      expect(result.current.recentInvestTx[0]?.kindLabel).toBe("買入");
    });
    expect(get).toHaveBeenCalledWith("stats/recent");
    expect(result.current.categoryName.get("c-exp")).toBe("餐飲");
  });

  it("excludes closed/deleted ledgers and maps totals", () => {
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      ledgers: [
        {
          id: "L-open",
          name: "進行中",
          start_date: "2026-08-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 2,
          is_deleted: 0,
        },
        {
          id: "L-closed",
          name: "已關",
          start_date: "2026-07-01",
          end_date: "2026-07-31",
          note: null,
          status: "closed",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "L-del",
          name: "已刪",
          start_date: "2026-06-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 1,
        },
      ],
      ledgerExpenses: [
        {
          id: "e1",
          ledger_id: "L-open",
          date: "2026-08-02",
          category_id: "lc1",
          entry_type: "expense",
          amount_twd: 100,
          amount_foreign: 0,
          foreign_currency: null,
          fee_twd: 0,
          description: "餐",
          payer: null,
          payer_user_id: "u1",
          pay_splits: [{ user_id: "u1", amount_twd: 100 }],
          cost_shares: [{ user_id: "u1", amount_twd: 100 }],
          created_by: "u1",
          receipts: [],
          receipt_url: null,
          voice_note_url: null,
          source: "manual",
          settled_tx_id: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    expect(result.current.activeLedgers.map((l) => l.id)).toEqual(["L-open"]);
    expect(result.current.activeLedgers[0]?.count).toBe(1);
    expect(result.current.activeLedgers[0]?.netTWD).toBeDefined();
  });

  it("maps active ledger totals from expenses API when store is empty", async () => {
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      ledgers: [],
      ledgerExpenses: [],
    });
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") {
        return jsonChain({
          ledgers: [
            {
              id: "L-api",
              name: "API帳本",
              start_date: "2026-09-01",
              end_date: null,
              note: null,
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              updated_at: 3,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p.startsWith("ledgers/L-api/expenses")) {
        return jsonChain({
          expenses: [
            {
              id: "e-api",
              ledger_id: "L-api",
              date: "2026-09-02",
              category_id: "lc1",
              entry_type: "expense",
              amount_twd: 250,
              amount_foreign: 0,
              foreign_currency: null,
              fee_twd: 0,
              description: "API餐",
              payer: null,
              payer_user_id: "u1",
              pay_splits_json: '[{"user_id":"u1","amount_twd":250}]',
              cost_shares_json: '[{"user_id":"u1","amount_twd":250}]',
              created_by: "u1",
              receipt_url: null,
              receipts_json: null,
              voice_note_url: null,
              source: "manual",
              settled_tx_id: null,
              updated_at: 2,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "portfolio-books") return jsonChain({ portfolioBooks: [] });
      if (p.includes("stats/net-worth")) {
        return jsonChain({
          tanks: 0,
          portfolio: 0,
          shared_books: 0,
          total: 0,
        });
      }
      if (p.includes("stats/recent")) return jsonChain(recentPayload());
      if (p.includes("/capital-events")) {
        return jsonChain({ portfolioCapitalEvents: [] });
      }
      if (p.includes("categories") || p === "categories") {
        return jsonChain({ groups: [], categories: [], ledgerCategories: [] });
      }
      const y = new Date().getFullYear();
      return jsonChain(yearStatsPayload(y, todayDashMonth(), 0, 0));
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.activeLedgers.map((l) => l.id)).toEqual(["L-api"]);
      expect(result.current.activeLedgers[0]?.count).toBe(1);
      expect(result.current.activeLedgers[0]?.name).toBe("API帳本");
    });
  });

  it("lists shared books for member user; empty without membership", () => {
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      portfolioBooks: [
        {
          id: "B1",
          name: "共投",
          currency: "USD",
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 3,
          is_deleted: 0,
        },
      ],
      portfolioMembers: [
        {
          book_id: "B1",
          user_id: "u1",
          role: "owner",
          nickname: "本人",
          updated_at: 1,
        },
      ],
      portfolioParticipants: [],
      portfolioCapitalEvents: [
        {
          id: "ce1",
          book_id: "B1",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 100,
          currency: "USD",
          note: null,
          created_by: "u1",
          date: "2026-01-02",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      rates: {
        rates: { TWD: 1, USD: 0.03 },
        updated_at: 1,
      },
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });
    expect(result.current.activeSharedBooks).toHaveLength(1);
    expect(result.current.activeSharedBooks[0]?.name).toBe("共投");
    const book = result.current.activeSharedBooks[0];
    expect(book).toBeDefined();
    expect(
      formatSharedHoldingAmount(
        book?.totalEquity ?? 0,
        book?.totalEquityTwd ?? null,
        "USD",
      ),
    ).not.toContain("台幣暫無");
  });

  it("builds the active-shared strip from the shared read lists", async () => {
    const { setPersonalReadsReady } = await import(
      "@/shared/lib/personalReadsGate"
    );
    setPersonalReadsReady(true);
    const y = new Date().getFullYear();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") {
        return jsonChain({
          ledgers: [
            {
              id: "L-server",
              name: "伺服器帳本",
              start_date: "2026-08-01",
              end_date: null,
              note: null,
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "portfolio-books") {
        return jsonChain({
          portfolioBooks: [
            {
              id: "B-server",
              name: "伺服器投資簿",
              currency: "TWD",
              status: "open",
              owner_user_id: "u1",
              sharing_paused: 0,
              sharing_paused_at: null,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "portfolio-books/B-server/capital-events") {
        return jsonChain({
          portfolioCapitalEvents: [
            {
              id: "ce-server",
              book_id: "B-server",
              kind: "contribute",
              member_user_id: "u1",
              participant_id: null,
              amount: 2500,
              currency: "TWD",
              note: null,
              created_by: "u1",
              date: "2026-08-01",
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "portfolio-books/B-server/members") {
        return jsonChain({
          members: [
            {
              book_id: "B-server",
              user_id: "u1",
              role: "owner",
              nickname: "本人",
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("stats/recent")) return jsonChain(recentPayload());
      if (p.includes("stats/net-worth")) {
        return jsonChain({
          tanks: 0,
          portfolio: 0,
          shared_books: 0,
          total: 0,
        });
      }
      return jsonChain(yearStatsPayload(y, todayDashMonth(), 0, 0));
    });

    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      ledgers: [],
      ledgerExpenses: [],
      portfolioBooks: [],
      portfolioMembers: [
        {
          book_id: "B-server",
          user_id: "u1",
          role: "owner",
          nickname: "本人",
          updated_at: 1,
        },
      ],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });

    await waitFor(() => {
      expect(result.current.activeLedgers.map((l) => l.id)).toEqual([
        "L-server",
      ]);
      expect(result.current.activeSharedBooks.map((b) => b.id)).toEqual([
        "B-server",
      ]);
      expect(result.current.activeSharedBooks[0]?.totalEquity).toBe(2500);
    });
    expect(get).toHaveBeenCalledWith("ledgers");
    expect(get).toHaveBeenCalledWith("portfolio-books");
    expect(get).toHaveBeenCalledWith("portfolio-books/B-server/capital-events");
    setPersonalReadsReady(false);
  });

  it("includes sharedBooks in personalNetWorth with exact currency.js addition", async () => {
    const y = new Date().getFullYear();
    mockDashboardApis(yearStatsPayload(y, todayDashMonth(), 0, 0), undefined, {
      tanks: 0.1,
      portfolio: 0.2,
      shared_books: 0.3,
      total: 0.6,
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });

    await waitFor(() => {
      expect(result.current.netWorthLoading).toBe(false);
      expect(result.current.personalNetWorth.sharedBooks).toBe(0.3);
    });
    expect(result.current.personalNetWorth).toEqual({
      tanks: 0.1,
      portfolio: 0.2,
      sharedBooks: 0.3,
      personalTotal: 0.6,
    });
  });

  it("falls back to asset-only local tanks only when api tanks, portfolio, and sharedBooks are all zero", async () => {
    const y = new Date().getFullYear();
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      fundingLocations: [
        {
          id: "cash-1",
          name: "現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 10000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cc-1",
          name: "信用卡",
          kind: "credit_card",
          bank_id: null,
          currency: "TWD",
          balance: -3000,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("stats/net-worth")) {
        return {
          json: vi.fn().mockRejectedValue(new Error("network fail")),
        };
      }
      if (p.includes("stats/recent")) return jsonChain(recentPayload());
      if (p === "ledgers" || p === "portfolio-books") {
        return jsonChain({ ledgers: [], portfolioBooks: [] });
      }
      if (p.includes("categories") || p === "categories") {
        return jsonChain({ groups: [], categories: [], ledgerCategories: [] });
      }
      return jsonChain(yearStatsPayload(y, todayDashMonth(), 0, 0));
    });

    const { result } = renderHook(() => useDashboardWorkspace(), {
      wrapper: withQueryClient(),
    });

    await waitFor(() => {
      expect(result.current.netWorthError).not.toBeNull();
    });
    expect(result.current.personalNetWorth).toEqual({
      tanks: 10000,
      portfolio: 0,
      sharedBooks: 0,
      personalTotal: 10000,
    });
  });
});
