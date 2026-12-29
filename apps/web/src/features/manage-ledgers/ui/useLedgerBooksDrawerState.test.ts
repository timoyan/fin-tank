import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { useLedgerBooksDrawerState } from "./useLedgerBooksDrawerState";

const triggerSync = vi.fn();
const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", nickname: "測試" },
    triggerSync,
    isMobile: false,
  }),
  useCatalogSessionEnabled: () => true,
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

describe("useLedgerBooksDrawerState", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockReturnValue(jsonChain({}));
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgers: [
        {
          id: "ledger-1",
          name: "旅遊",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
    });
    triggerSync.mockClear();
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  it("resets selection when isOpen becomes false", () => {
    const { result, rerender } = renderHook(
      (props: { isOpen: boolean; initialLedgerId?: string | null }) =>
        useLedgerBooksDrawerState({
          isOpen: props.isOpen,
          initialLedgerId: props.initialLedgerId,
        }),
      {
        initialProps: { isOpen: true, initialLedgerId: "ledger-1" },
        wrapper: createQueryClientWrapper(),
      },
    );

    expect(result.current.selectedLedgerId).toBe("ledger-1");

    rerender({ isOpen: false, initialLedgerId: "ledger-1" });
    expect(result.current.selectedLedgerId).toBeNull();
    expect(result.current.isCreating).toBe(false);
    expect(result.current.addExpenseOpen).toBe(false);
  });

  it("enters create mode when startCreating is true", () => {
    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          startCreating: true,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    expect(result.current.isCreating).toBe(true);
    expect(result.current.selectedLedgerId).toBeNull();
  });

  it("selectLedger clears mobile dialogs and tabs", () => {
    const onLedgerSelected = vi.fn();
    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          onLedgerSelected,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    act(() => {
      result.current.setAddExpenseOpen(true);
      result.current.setManageOpen(true);
      result.current.setDetailTab("members");
    });

    act(() => {
      result.current.selectLedger("ledger-1");
    });

    expect(result.current.selectedLedgerId).toBe("ledger-1");
    expect(result.current.addExpenseOpen).toBe(false);
    expect(result.current.manageOpen).toBe(false);
    expect(result.current.detailTab).toBe("expense");
    expect(onLedgerSelected).toHaveBeenCalledWith("ledger-1");
  });
});

describe("useLedgerBooksDrawerState shared reads", () => {
  beforeEach(() => {
    get.mockReset();
    useFinanceStore.getState().importState({ ...DEFAULT_STATE, ledgers: [] });
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = "";
  });

  function mockSharedReads(expenseDescription: string) {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "ledgers") {
        return jsonChain({
          ledgers: [
            {
              id: "ledger-server",
              name: "伺服器帳本",
              start_date: "2026-03-01",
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
      if (p.includes("/categories")) {
        return jsonChain({
          ledgerCategories: [
            {
              id: "cat-server",
              ledger_id: "ledger-server",
              name: "餐飲",
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p.includes("/expenses")) {
        return jsonChain({
          expenses: [
            {
              id: "exp-server",
              ledger_id: "ledger-server",
              date: "2026-03-02",
              category_id: "cat-server",
              entry_type: "expense",
              amount_twd: 300,
              amount_foreign: 0,
              foreign_currency: null,
              fee_twd: 0,
              description: expenseDescription,
              payer: null,
              payer_user_id: "u1",
              pay_splits_json: '[{"user_id":"u1","amount_twd":300}]',
              cost_shares_json: '[{"user_id":"u1","amount_twd":300}]',
              created_by: "u1",
              receipt_url: null,
              receipts_json: null,
              voice_note_url: null,
              source: "manual",
              settled_tx_id: null,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      return jsonChain({});
    });
  }

  it("renders server-backed ledgers, expenses, and categories", async () => {
    mockSharedReads("伺服器晚餐");

    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          initialLedgerId: "ledger-server",
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => {
      expect(result.current.selectedLedger?.name).toBe("伺服器帳本");
      expect(result.current.ledgerExps).toHaveLength(1);
      expect(result.current.selectedLedgerCats).toHaveLength(1);
    });
    expect(result.current.ledgerExps[0]?.description).toBe("伺服器晚餐");
    expect(result.current.ledgerTotals?.count).toBe(1);
    expect(result.current.catName.get("cat-server")).toBe("餐飲");
  });

  it("keeps the last good rows visible while a refetch is in flight", async () => {
    mockSharedReads("伺服器晚餐");

    const { result, rerender } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          initialLedgerId: "ledger-server",
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => expect(result.current.ledgerExps).toHaveLength(1));

    get.mockImplementation(() => ({
      json: vi.fn(() => new Promise(() => {})),
    }));
    rerender();

    expect(result.current.selectedLedger?.name).toBe("伺服器帳本");
    expect(result.current.ledgerExps).toHaveLength(1);
  });

  it("handleCreate seeds default categories and selects the new ledger", () => {
    get.mockReturnValue(jsonChain({ ledgers: [] }));
    const onLedgerSelected = vi.fn();
    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          startCreating: true,
          onLedgerSelected,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    act(() => {
      result.current.setName("沖繩");
    });
    act(() => {
      result.current.handleCreate({
        preventDefault() {},
      } as unknown as React.FormEvent);
    });

    expect(result.current.createError).toBeNull();
    expect(result.current.isCreating).toBe(false);
    expect(useFinanceStore.getState().ledgers).toHaveLength(1);
    const created = useFinanceStore.getState().ledgers[0];
    expect(created?.name).toBe("沖繩");
    expect(result.current.selectedLedgerId).toBe(created?.id);
    expect(onLedgerSelected).toHaveBeenCalledWith(created?.id);
    expect(triggerSync).toHaveBeenCalled();
    expect(
      useFinanceStore
        .getState()
        .ledgerCategories.filter(
          (c) => c.ledger_id === created?.id && c.is_deleted !== 1,
        ).length,
    ).toBeGreaterThan(0);
  });

  it("handleCloseLedger closes RQ-backed ledger with seed and clears selection", async () => {
    mockSharedReads("伺服器晚餐");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onLedgerSelected = vi.fn();

    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          initialLedgerId: "ledger-server",
          onLedgerSelected,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() =>
      expect(result.current.selectedLedger?.id).toBe("ledger-server"),
    );

    act(() => {
      result.current.handleCloseLedger();
    });

    expect(
      useFinanceStore.getState().ledgers.find((l) => l.id === "ledger-server")
        ?.status,
    ).toBe("closed");
    expect(result.current.selectedLedgerId).toBeNull();
    expect(onLedgerSelected).toHaveBeenCalledWith(null);
    expect(triggerSync).toHaveBeenCalled();
  });

  it("handleReopenLedger reopens a closed ledger and triggers sync", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ledgers: [
        {
          id: "ledger-closed",
          name: "已關閉帳本",
          start_date: "2026-02-01",
          end_date: "2026-02-05",
          note: null,
          status: "closed",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 10,
          is_deleted: 0,
        },
      ],
    });
    get.mockReturnValue(
      jsonChain({ ledgers: [], expenses: [], ledgerCategories: [] }),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { result } = renderHook(
      () =>
        useLedgerBooksDrawerState({
          isOpen: true,
          initialLedgerId: "ledger-closed",
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() =>
      expect(result.current.selectedLedger?.id).toBe("ledger-closed"),
    );

    act(() => {
      result.current.handleReopenLedger();
    });

    expect(
      useFinanceStore.getState().ledgers.find((l) => l.id === "ledger-closed")
        ?.status,
    ).toBe("open");
    expect(triggerSync).toHaveBeenCalled();
  });
});
