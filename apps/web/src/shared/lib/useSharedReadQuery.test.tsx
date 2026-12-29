import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/api/queryKeys";
import {
  useMergedBookCapitalEvents,
  useMergedLedgerCategories,
  useMergedLedgerExpenses,
  useMergedLedgerExpensesForLedgers,
  useMergedLedgerMembersForLedgers,
  useMergedSharedLedgers,
  useSharedBookCapitalEventsQuery,
  useSharedLedgerExpensesQuery,
  useSharedLedgersQuery,
  useSharedPortfolioBooksQuery,
} from "@/shared/lib/useSharedReadQuery";
import type {
  Ledger,
  LedgerCategory,
  LedgerExpense,
  LedgerMember,
  PortfolioCapitalEvent,
} from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function wrapQueryClient(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function serverLedger(id: string, updatedAt: number, name = "日本行") {
  return {
    id,
    name,
    start_date: "2026-09-01",
    end_date: null,
    note: null,
    status: "settled",
    owner_user_id: "u1",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: updatedAt,
    is_deleted: 0,
  };
}

function storeLedger(id: string, updatedAt: number, name: string): Ledger {
  return {
    id,
    name,
    start_date: "2026-09-01",
    end_date: null,
    note: null,
    status: "open",
    owner_user_id: "u1",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: updatedAt,
    is_deleted: 0,
  };
}

function serverExpense(id: string, date: string, ledgerId = "L1") {
  return {
    id,
    ledger_id: ledgerId,
    date,
    category_id: "ledcat-1",
    entry_type: "expense",
    amount_twd: 1200,
    amount_foreign: 0,
    foreign_currency: null,
    fee_twd: 0,
    description: "晚餐",
    payer: null,
    payer_user_id: "u1",
    pay_splits_json: '[{"user_id":"u1","amount_twd":1200}]',
    cost_shares_json:
      '[{"user_id":"u1","amount_twd":600},{"user_id":"u2","amount_twd":600}]',
    created_by: "u1",
    receipt_url: null,
    receipts_json: null,
    voice_note_url: null,
    source: "manual",
    settled_tx_id: null,
    updated_at: 10,
    is_deleted: 0,
  };
}

describe("shared read facades", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("maps GET /api/ledgers and normalizes legacy settled status", async () => {
    get.mockReturnValue(jsonChain({ ledgers: [serverLedger("L1", 10)] }));

    const { result } = renderHook(() => useSharedLedgersQuery(), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(get).toHaveBeenCalledWith("ledgers");
    expect(result.current.value[0]).toMatchObject({
      id: "L1",
      status: "closed",
      owner_user_id: "u1",
      updated_at: 10,
    });
    expect(result.current.error).toBeNull();
  });

  it("still maps a legacy bare-array cache entry after raw GET change", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.list, [
      serverLedger("L-legacy", 4, "舊快取"),
    ]);
    const Wrapper = wrapQueryClient(client);
    const { result } = renderHook(() => useSharedLedgersQuery(false), {
      wrapper: Wrapper,
    });
    // enabled=false keeps the seeded cache; map must still accept a bare array.
    expect(result.current.value).toEqual([
      expect.objectContaining({ id: "L-legacy", name: "舊快取" }),
    ]);
  });

  it("batch member merge maps raw { members } cache without .filter crash", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.members("L1"), {
      members: [
        {
          ledger_id: "L1",
          user_id: "u1",
          role: "owner",
          nickname: "主",
          updated_at: 9,
        },
      ],
    });
    const Wrapper = wrapQueryClient(client);
    const store: LedgerMember[] = [];
    const { result } = renderHook(
      () => useMergedLedgerMembersForLedgers(store, ["L1"], false),
      { wrapper: Wrapper },
    );
    expect(result.current.value).toEqual([
      expect.objectContaining({
        ledger_id: "L1",
        user_id: "u1",
        role: "owner",
      }),
    ]);
  });

  it("maps raw { ledgerCategories } cache for scoped category query", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.categories("L1"), {
      ledgerCategories: [
        {
          id: "c1",
          ledger_id: "L1",
          name: "餐飲",
          updated_at: 3,
          is_deleted: 0,
        },
      ],
    });
    const Wrapper = wrapQueryClient(client);
    const { result } = renderHook(
      () => useMergedLedgerCategories([], "L1", false),
      { wrapper: Wrapper },
    );
    expect(result.current.value).toEqual([
      expect.objectContaining({ id: "c1", name: "餐飲" }),
    ]);
  });

  it("issues no request while logged out or without a container id", () => {
    get.mockReturnValue(jsonChain({ ledgers: [] }));
    const wrapper = createQueryClientWrapper();

    renderHook(() => useSharedLedgersQuery(false), { wrapper });
    renderHook(() => useSharedBookCapitalEventsQuery(null), { wrapper });
    renderHook(() => useSharedLedgerExpensesQuery(null), { wrapper });

    expect(get).not.toHaveBeenCalled();
  });

  it("surfaces an error message while keeping the last good value", async () => {
    get.mockReturnValueOnce(jsonChain({ ledgers: [serverLedger("L1", 10)] }));
    const { result, rerender } = renderHook(() => useSharedLedgersQuery(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() => expect(result.current.value).toHaveLength(1));

    get.mockImplementation(() => ({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    }));
    rerender();

    expect(result.current.value).toHaveLength(1);
    expect(result.current.value[0]?.id).toBe("L1");
  });

  it("reports the portfolio error copy when the books read fails", async () => {
    get.mockImplementation(() => ({
      json: vi.fn().mockRejectedValue(new Error("boom")),
    }));
    const { result } = renderHook(() => useSharedPortfolioBooksQuery(), {
      wrapper: createQueryClientWrapper(),
    });
    await waitFor(() =>
      expect(result.current.error).toBe("無法載入共享投資簿"),
    );
    expect(result.current.value).toEqual([]);
  });

  it("flattens expense pages before exposing them", async () => {
    get.mockImplementation((path: unknown) => {
      if (String(path).includes("cursor=")) {
        return jsonChain({ expenses: [serverExpense("exp-1", "2026-09-18")] });
      }
      return jsonChain({
        expenses: [serverExpense("exp-2", "2026-09-19")],
        nextCursor: "cursor-2",
      });
    });

    const { result } = renderHook(() => useSharedLedgerExpensesQuery("L1"), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(result.current.hasNextPage).toBe(true);
    // Splits hydrate client-side from the JSON columns.
    expect(result.current.value[0]?.pay_splits).toEqual([
      { user_id: "u1", amount_twd: 1200 },
    ]);
    expect(result.current.value[0]?.cost_shares).toHaveLength(2);

    result.current.fetchNextPage();
    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(result.current.value.map((e) => e.id)).toEqual(["exp-2", "exp-1"]);
    expect(result.current.hasNextPage).toBe(false);
  });

  it("skips expense pages missing expenses so merge filter does not read ledger_id of undefined", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.expenses("L1"), {
      pages: [
        { expenses: [serverExpense("exp-ok", "2026-09-19")], nextCursor: "x" },
        // Stale／partial page shape after invalidate — must not inject undefined
        { nextCursor: undefined } as { expenses?: unknown },
        { expenses: [undefined as unknown as LedgerExpense] },
      ],
      pageParams: ["", "x", "y"],
    });
    const Wrapper = wrapQueryClient(client);
    const { result } = renderHook(
      () => useMergedLedgerExpenses([], "L1", false),
      { wrapper: Wrapper },
    );
    expect(result.current.value.map((e) => e.id)).toEqual(["exp-ok"]);
  });

  it("unwraps nested InfiniteData mistaken for a page (useQuery/useInfiniteQuery key clash)", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const inner = {
      expenses: [serverExpense("exp-a", "2026-09-01")],
      nextCursor: undefined as string | undefined,
    };
    client.setQueryData(queryKeys.shared.ledgers.expenses("L1"), {
      // Wrong shape: InfiniteData nested as the sole "page"
      pages: [{ pages: [inner], pageParams: [""] }],
      pageParams: [""],
    });
    const Wrapper = wrapQueryClient(client);
    const { result } = renderHook(
      () => useMergedLedgerExpenses([], "L1", false),
      { wrapper: Wrapper },
    );
    expect(result.current.value.map((e) => e.id)).toEqual(["exp-a"]);
  });

  it("expense preview does not clobber multi-page infinite cache", async () => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.startsWith("ledgers/L1/expenses")) {
        return jsonChain({
          expenses: [serverExpense("e-new", "2026-09-10", "L1")],
        });
      }
      return jsonChain({ expenses: [] });
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(queryKeys.shared.ledgers.expenses("L1"), {
      pages: [
        {
          expenses: [serverExpense("e1", "2026-09-02", "L1")],
          nextCursor: "c2",
        },
        {
          expenses: [serverExpense("e0", "2026-09-01", "L1")],
          nextCursor: undefined,
        },
      ],
      pageParams: ["", "c2"],
    });
    const Wrapper = wrapQueryClient(client);
    const { result } = renderHook(
      () => useMergedLedgerExpensesForLedgers([], ["L1"]),
      { wrapper: Wrapper },
    );
    await waitFor(() =>
      expect(result.current.value.map((e) => e.id)).toContain("e-new"),
    );
    const infinite = client.getQueryData<{
      pages: { expenses: { id: string }[] }[];
    }>(queryKeys.shared.ledgers.expenses("L1"));
    expect(infinite?.pages).toHaveLength(2);
    expect(infinite?.pages.flatMap((p) => p.expenses.map((e) => e.id))).toEqual(
      ["e1", "e0"],
    );
  });
});

describe("shared read overlays", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("lets a newer store row win and keeps store-only rows", async () => {
    get.mockReturnValue(
      jsonChain({ ledgers: [serverLedger("L1", 10, "伺服器名")] }),
    );
    const store = [
      storeLedger("L1", 20, "本地未推送"),
      storeLedger("L9", 5, "離線新增"),
    ];

    const { result } = renderHook(() => useMergedSharedLedgers(store), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(result.current.value.find((l) => l.id === "L1")?.name).toBe(
      "本地未推送",
    );
    expect(result.current.value.map((l) => l.id)).toContain("L9");
  });

  it("excludes other containers' store rows from a scoped category overlay", async () => {
    get.mockReturnValue(
      jsonChain({
        ledgerCategories: [
          {
            id: "c1",
            ledger_id: "L1",
            name: "餐飲",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
      }),
    );
    const store: LedgerCategory[] = [
      { id: "c2", ledger_id: "L1", name: "交通", updated_at: 1, is_deleted: 0 },
      {
        id: "c-other",
        ledger_id: "L2",
        name: "別本科目",
        updated_at: 99,
        is_deleted: 0,
      },
    ];

    const { result } = renderHook(
      () => useMergedLedgerCategories(store, "L1"),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(result.current.value.map((c) => c.id).sort()).toEqual(["c1", "c2"]);
  });

  it("drops keepPreviousData server rows from another ledger while scoped", async () => {
    // Simulate a transitioning key: API returns L2 categories for the L1 path.
    get.mockReturnValue(
      jsonChain({
        ledgerCategories: [
          {
            id: "c-leak",
            ledger_id: "L2",
            name: "洩漏科目",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
      }),
    );

    const { result } = renderHook(() => useMergedLedgerCategories([], "L1"), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.value).toHaveLength(0);
  });

  it("excludes other books' store rows from a scoped capital overlay", async () => {
    get.mockReturnValue(
      jsonChain({
        portfolioCapitalEvents: [
          {
            id: "pce-1",
            book_id: "B1",
            kind: "bogus",
            member_user_id: "u1",
            participant_id: "",
            amount: 100,
            currency: "USD",
            note: null,
            created_by: "u1",
            date: "2026-09-01",
            updated_at: 10,
            is_deleted: 0,
          },
        ],
      }),
    );
    const store: PortfolioCapitalEvent[] = [
      {
        id: "pce-other",
        book_id: "B2",
        kind: "contribute",
        member_user_id: "u1",
        participant_id: null,
        amount: 1,
        currency: "TWD",
        note: null,
        created_by: "u1",
        date: "2026-01-01",
        updated_at: 99,
        is_deleted: 0,
      },
    ];

    const { result } = renderHook(
      () => useMergedBookCapitalEvents(store, "B1"),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => expect(result.current.value).toHaveLength(1));
    expect(result.current.value[0]).toMatchObject({
      id: "pce-1",
      kind: "contribute",
      participant_id: null,
    });
  });

  it("overlays store expenses onto flattened pages, scoped to the ledger", async () => {
    get.mockReturnValue(
      jsonChain({ expenses: [serverExpense("exp-1", "2026-09-18")] }),
    );
    const store = [
      {
        ...(serverExpense(
          "exp-local",
          "2026-09-20",
        ) as unknown as LedgerExpense),
        pay_splits: [],
        cost_shares: [],
        receipts: [],
      },
      {
        ...(serverExpense(
          "exp-other",
          "2026-09-21",
          "L2",
        ) as unknown as LedgerExpense),
        pay_splits: [],
        cost_shares: [],
        receipts: [],
      },
    ];

    const { result } = renderHook(() => useMergedLedgerExpenses(store, "L1"), {
      wrapper: createQueryClientWrapper(),
    });

    await waitFor(() => expect(result.current.value).toHaveLength(2));
    expect(result.current.value.map((e) => e.id).sort()).toEqual([
      "exp-1",
      "exp-local",
    ]);
  });

  it("batches expenses for capped ledger ids with the same cache keys", async () => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.startsWith("ledgers/L1/expenses")) {
        return jsonChain({
          expenses: [serverExpense("e1", "2026-09-01", "L1")],
        });
      }
      if (p.startsWith("ledgers/L2/expenses")) {
        return jsonChain({
          expenses: [serverExpense("e2", "2026-09-02", "L2")],
        });
      }
      return jsonChain({ expenses: [] });
    });

    const store: LedgerExpense[] = [
      {
        ...(serverExpense(
          "e-local",
          "2026-09-03",
          "L1",
        ) as unknown as LedgerExpense),
        pay_splits: [],
        cost_shares: [],
        receipts: [],
      },
    ];

    const { result } = renderHook(
      () => useMergedLedgerExpensesForLedgers(store, ["L1", "L2", "L1"]),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() =>
      expect(result.current.value.length).toBeGreaterThanOrEqual(2),
    );
    const ids = result.current.value.map((e) => e.id).sort();
    expect(ids).toEqual(["e-local", "e1", "e2"]);
    expect(get).toHaveBeenCalledWith("ledgers/L1/expenses");
    expect(get).toHaveBeenCalledWith("ledgers/L2/expenses");
  });
});
