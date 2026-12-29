import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { FormEvent, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { currentMonthFilterRange } from "./transactionListHelpers";
import { useTransactionListWorkspace } from "./useTransactionListWorkspace";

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
  return {
    json: vi.fn().mockResolvedValue(data),
  };
}

function fakeSubmitEvent(): FormEvent {
  return { preventDefault: () => {} } as FormEvent;
}

function cashTx(over: {
  id: string;
  date?: string;
  amount?: number;
  description?: string;
  kind?: "cash" | "buy" | "sell" | "dividend";
  category_id?: string;
  is_deleted?: number;
  updated_at?: number;
}) {
  const { from } = currentMonthFilterRange();
  return {
    id: over.id,
    date: over.date || from,
    category_id: over.category_id || "c-exp",
    amount: over.amount ?? -100,
    source_funding_id: "cash",
    dest_funding_id: null,
    description: over.description ?? null,
    currency: "TWD" as const,
    exchange_rate: 1,
    updated_at: over.updated_at ?? 1,
    is_deleted: over.is_deleted ?? 0,
    kind: over.kind || ("cash" as const),
  };
}

/** YYYY-MM-DD inside the default month filter (day clamped to 1–28). */
function inCurrentMonth(day: number): string {
  const { from } = currentMonthFilterRange();
  const d = Math.min(28, Math.max(1, day));
  return `${from.slice(0, 8)}${String(d).padStart(2, "0")}`;
}

function seedBase() {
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
    rates: { rates: { TWD: 1, USD: 32 }, updated_at: 1 },
  });
}

function withQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe("useTransactionListWorkspace", () => {
  beforeEach(() => {
    seedBase();
    syncStatusRef.current = "synced";
    get.mockReset();
    get.mockReturnValue(jsonChain({ items: [] }));
  });

  afterEach(() => {
    cleanup();
  });

  it("defaults date filters to current month; clearFilters resets to that range", async () => {
    const { from, to } = currentMonthFilterRange();
    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    expect(result.current.filterFrom).toBe(from);
    expect(result.current.filterTo).toBe(to);

    await waitFor(() => {
      expect(get).toHaveBeenCalled();
    });

    act(() => {
      result.current.setFilterFrom("2026-01-01");
      result.current.setFilterTo("2026-01-31");
      result.current.setFilterCategoryId("c-inc");
    });
    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.filterFrom).toBe(from);
    expect(result.current.filterTo).toBe(to);
    expect(result.current.filterCategoryId).toBe("");
  });

  it("listedTxs LWW-overlay store onto GET (local-only and newer edits win)", async () => {
    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      transactions: [
        cashTx({
          id: "local-only",
          date: inCurrentMonth(15),
          amount: -10,
          updated_at: 5,
        }),
        cashTx({
          id: "shared",
          date: inCurrentMonth(10),
          amount: -99,
          description: "edited locally",
          updated_at: 10,
        }),
      ],
    });

    get.mockReturnValue(
      jsonChain({
        items: [
          {
            id: "api-only",
            date: inCurrentMonth(10),
            amount: -20,
            currency: "TWD",
            exchange_rate: 1,
            category_id: "c-exp",
            category_name: "餐飲",
            source_funding_id: "cash",
            dest_funding_id: null,
            description: "from api",
            kind: "cash",
            updated_at: 2,
          },
          {
            id: "shared",
            date: inCurrentMonth(10),
            amount: -50,
            currency: "TWD",
            exchange_rate: 1,
            category_id: "c-exp",
            category_name: "餐飲",
            source_funding_id: "cash",
            dest_funding_id: null,
            description: "stale api",
            kind: "cash",
            updated_at: 3,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.remoteLoading).toBe(false);
    });
    const ids = result.current.listedTxs.map((t) => t.id);
    expect(ids).toContain("local-only");
    expect(ids).toContain("api-only");
    expect(ids).toContain("shared");
    expect(
      result.current.listedTxs.find((t) => t.id === "shared")?.description,
    ).toBe("edited locally");
    expect(
      result.current.listedTxs.find((t) => t.id === "shared")?.amount,
    ).toBe(-99);
    expect(get).toHaveBeenCalled();
    expect(
      get.mock.calls.some((c) => String(c[0] ?? "").includes("transactions?")),
    ).toBe(true);
  });

  it("keeps a pending edit when the server stamp is newer", async () => {
    const future = Date.now() + 86_400_000;
    get.mockReturnValue(
      jsonChain({
        items: [
          {
            id: "shared",
            date: inCurrentMonth(10),
            amount: -50,
            currency: "TWD",
            exchange_rate: 1,
            category_id: "c-exp",
            category_name: "餐飲",
            source_funding_id: "cash",
            dest_funding_id: null,
            description: "server newer",
            kind: "cash",
            updated_at: future,
          },
        ],
      }),
    );
    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(
        result.current.listedTxs.find((t) => t.id === "shared")?.description,
      ).toBe("server newer");
    });

    act(() => {
      result.current.openEdit("shared");
    });
    act(() => {
      result.current.setNewTxDesc("local edit");
      result.current.setNewTxAmount("20");
    });
    act(() => {
      result.current.handleSaveTransaction(fakeSubmitEvent());
    });

    const row = result.current.listedTxs.find((t) => t.id === "shared");
    expect(row?.description).toBe("local edit");
    expect(row?.amount).toBe(-20);
  });

  it("filtered listedTxs load from GET /api/transactions", async () => {
    get.mockReturnValue(
      jsonChain({
        items: [
          {
            id: "remote-1",
            date: "2026-09-04",
            amount: 100,
            currency: "TWD",
            exchange_rate: 1,
            category_id: "c-inc",
            category_name: "薪資",
            source_funding_id: "cash",
            dest_funding_id: null,
            description: null,
            kind: "cash",
            updated_at: 9,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    act(() => {
      result.current.setFilterFrom("2026-09-04");
      result.current.setFilterTo("2026-09-04");
    });

    await waitFor(() => {
      expect(result.current.remoteLoading).toBe(false);
      expect(result.current.listedTxs.map((t) => t.id)).toEqual(["remote-1"]);
    });
    expect(
      get.mock.calls.some((c) =>
        String(c[0] ?? "").includes("from=2026-09-04"),
      ),
    ).toBe(true);
  });

  it("cash save: invalid amount keeps drawer open; success closes drawer and lists optimistically", async () => {
    const { from, to } = currentMonthFilterRange();
    get.mockReturnValue(jsonChain({ items: [] }));
    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.remoteLoading).toBe(false);
    });

    act(() => {
      result.current.openNew();
    });
    expect(result.current.drawerOpen).toBe(true);
    expect(result.current.activeCell?.categoryId).toBeTruthy();

    act(() => {
      result.current.setNewTxAmount("0");
    });
    act(() => {
      result.current.handleSaveTransaction(fakeSubmitEvent());
    });
    expect(result.current.formError).toBe("請輸入有效金額");
    expect(result.current.drawerOpen).toBe(true);
    expect(useFinanceStore.getState().transactions).toHaveLength(0);

    act(() => {
      result.current.setNewTxAmount("123");
      result.current.setNewTxDesc("午餐");
      result.current.setNewTxDate(from);
      result.current.handleCategoryChange("c-exp");
    });
    act(() => {
      result.current.handleSaveTransaction(fakeSubmitEvent());
    });
    expect(result.current.drawerOpen).toBe(false);
    expect(result.current.formError).toBeNull();
    const txs = useFinanceStore
      .getState()
      .transactions.filter((t) => t.is_deleted !== 1);
    expect(txs).toHaveLength(1);
    expect(txs[0]?.amount).toBe(-123);
    expect(txs[0]?.category_id).toBe("c-exp");
    expect(txs[0]?.description).toBe("午餐");
    // Optimistic: listed before sync/API reconcile (avoids stale D1 race)
    expect(result.current.listedTxs.map((t) => t.id)).toEqual([txs[0]?.id]);
    expect(txs[0]?.date >= from && txs[0]?.date <= to).toBe(true);
  });

  it("fin-quick-add directAdd writes cash transaction without opening drawer", async () => {
    const { from } = currentMonthFilterRange();
    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.remoteLoading).toBe(false);
    });
    expect(result.current.drawerOpen).toBe(false);

    act(() => {
      window.dispatchEvent(
        new CustomEvent("fin-quick-add", {
          detail: {
            directAdd: true,
            categoryId: "c-exp",
            tankId: "cash",
            amount: 50,
            description: "捷運",
            date: from,
          },
        }),
      );
    });

    expect(result.current.drawerOpen).toBe(false);
    const txs = useFinanceStore
      .getState()
      .transactions.filter((t) => t.is_deleted !== 1);
    expect(txs).toHaveLength(1);
    expect(txs[0]?.amount).toBe(-50);
    expect(txs[0]?.description).toBe("捷運");
    expect(txs[0]?.date).toBe(from);
    // Optimistic list when date is inside default month filters
    expect(result.current.listedTxs.map((t) => t.id)).toContain(txs[0]?.id);
  });

  it("fetchMoreListedTxs appends next cursor page", async () => {
    get.mockImplementation((path: unknown) => {
      const url = String(path ?? "");
      if (!url.includes("transactions?")) {
        return jsonChain({ items: [] });
      }
      if (url.includes("cursor=cur1")) {
        return jsonChain({
          items: [
            {
              id: "p2",
              date: "2026-09-10",
              amount: -2,
              currency: "TWD",
              exchange_rate: 1,
              category_id: "c-exp",
              category_name: "餐飲",
              source_funding_id: "cash",
              dest_funding_id: null,
              description: null,
              kind: "cash",
              updated_at: 1,
            },
          ],
        });
      }
      return jsonChain({
        items: [
          {
            id: "p1",
            date: "2026-09-20",
            amount: -1,
            currency: "TWD",
            exchange_rate: 1,
            category_id: "c-exp",
            category_name: "餐飲",
            source_funding_id: "cash",
            dest_funding_id: null,
            description: null,
            kind: "cash",
            updated_at: 2,
          },
        ],
        next_cursor: "cur1",
        total: 2,
      });
    });

    const { result } = renderHook(() => useTransactionListWorkspace(), {
      wrapper: withQueryClient(),
    });
    await waitFor(() => {
      expect(result.current.listedTxs.map((t) => t.id)).toEqual(["p1"]);
      expect(result.current.listHasMore).toBe(true);
      expect(result.current.listTotal).toBe(2);
    });

    act(() => {
      result.current.fetchMoreListedTxs();
    });
    await waitFor(() => {
      expect(result.current.listedTxs.map((t) => t.id)).toEqual(["p1", "p2"]);
      expect(result.current.listHasMore).toBe(false);
    });
    expect(
      get.mock.calls.some((c) => String(c[0] ?? "").includes("cursor=cur1")),
    ).toBe(true);
  });
});
