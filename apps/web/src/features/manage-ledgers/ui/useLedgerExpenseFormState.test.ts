import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { LedgerExpense } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { useLedgerExpenseFormState } from "./useLedgerExpenseFormState";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function seedStore(rates: Record<string, number> = { JPY: 4.5 }) {
  useFinanceStore.getState().importState({
    ...DEFAULT_STATE,
    rates: { rates, updated_at: 1 },
    ledgers: [
      {
        id: "led-1",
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
    ledgerCategories: [
      {
        id: "cat-1",
        ledger_id: "led-1",
        name: "餐飲",
        is_deleted: 0,
        updated_at: 1,
      },
    ],
    ledgerMembers: [
      {
        ledger_id: "led-1",
        user_id: "u1",
        role: "owner",
        nickname: "甲",
        updated_at: 1,
      },
    ],
  });
}

const editingExpense: LedgerExpense = {
  id: "exp-1",
  ledger_id: "led-1",
  date: "2026-08-01",
  category_id: "cat-1",
  entry_type: "expense",
  amount_twd: 120,
  amount_foreign: 0,
  foreign_currency: null,
  fee_twd: 5,
  description: "咖啡",
  payer: "甲",
  payer_user_id: "u1",
  pay_splits: [{ user_id: "u1", amount_twd: 125 }],
  cost_shares: [{ user_id: "u1", amount_twd: 125 }],
  created_by: "u1",
  receipts: [{ id: "r1", content_type: "image/webp", updated_at: 1 }],
  receipt_url: null,
  voice_note_url: null,
  source: "receipt",
  settled_tx_id: null,
  updated_at: 1,
  is_deleted: 0,
};

describe("useLedgerExpenseFormState", () => {
  beforeEach(() => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("/categories")) {
        return jsonChain({
          ledgerCategories: [
            {
              id: "cat-1",
              ledger_id: "led-1",
              name: "餐飲",
              is_deleted: 0,
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("/members")) {
        return jsonChain({ members: [] });
      }
      if (p.includes("/participants")) {
        return jsonChain({ participants: [] });
      }
      return jsonChain({ ledgerCategories: [] });
    });
    setPersonalReadsReady(true);
    seedStore();
  });

  afterEach(() => {
    setPersonalReadsReady(false);
    cleanup();
  });

  it("hydrates fields from editing expense", () => {
    const { result } = renderHook(
      () =>
        useLedgerExpenseFormState({
          ledgerId: "led-1",
          editing: editingExpense,
          user: { id: "u1", nickname: "甲", email: "a@b.c" },
        }),
      { wrapper: createQueryClientWrapper() },
    );

    expect(result.current.date).toBe("2026-08-01");
    expect(result.current.amountTwd).toBe("120");
    expect(result.current.feeTwd).toBe("5");
    expect(result.current.desc).toBe("咖啡");
    expect(result.current.receipts).toHaveLength(1);
    expect(result.current.entrySource).toBe("receipt");
    expect(result.current.isEditing).toBe(true);
  });

  it("auto-fills TWD from foreign rate when TWD blank", () => {
    const { result } = renderHook(
      () =>
        useLedgerExpenseFormState({
          ledgerId: "led-1",
          user: { id: "u1", nickname: "甲", email: "a@b.c" },
        }),
      { wrapper: createQueryClientWrapper() },
    );

    act(() => {
      result.current.setAmountForeign("450");
      result.current.setForeignCurrency("JPY");
    });

    expect(result.current.amountTwd).not.toBe("");
    expect(result.current.rateHint).toMatch(/匯率/);
  });

  it("locks TWD after manual edit so foreign change does not overwrite", () => {
    const { result } = renderHook(
      () =>
        useLedgerExpenseFormState({
          ledgerId: "led-1",
          user: { id: "u1", nickname: "甲", email: "a@b.c" },
        }),
      { wrapper: createQueryClientWrapper() },
    );

    act(() => {
      result.current.onTwdChange("99");
    });
    act(() => {
      result.current.setAmountForeign("450");
    });

    expect(result.current.amountTwd).toBe("99");
  });

  it("loads parties from shared member reads when store roster is empty", async () => {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("/categories")) {
        return jsonChain({
          ledgerCategories: [
            {
              id: "cat-1",
              ledger_id: "led-1",
              name: "餐飲",
              is_deleted: 0,
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("/members")) {
        return jsonChain({
          members: [
            {
              ledger_id: "led-1",
              user_id: "u1",
              role: "owner",
              nickname: "甲",
              updated_at: 1,
            },
            {
              ledger_id: "led-1",
              user_id: "u2",
              role: "editor",
              nickname: "乙",
              updated_at: 1,
            },
          ],
        });
      }
      if (p.includes("/participants")) {
        return jsonChain({
          participants: [
            {
              id: "part-1",
              ledger_id: "led-1",
              display_name: "訪客丙",
              linked_user_id: null,
              updated_at: 1,
              is_deleted: 0,
            },
          ],
        });
      }
      return jsonChain({});
    });

    useFinanceStore.getState().importState({
      ...useFinanceStore.getState(),
      ledgerMembers: [],
      ledgerParticipants: [],
    });

    const { result } = renderHook(
      () =>
        useLedgerExpenseFormState({
          ledgerId: "led-1",
          user: { id: "u1", nickname: "甲", email: "a@b.c" },
        }),
      { wrapper: createQueryClientWrapper() },
    );

    await waitFor(() => {
      expect(result.current.parties).toHaveLength(3);
    });
    expect(result.current.multi).toBe(true);
    expect(result.current.parties.map((p) => p.label)).toEqual(
      expect.arrayContaining(["甲", "乙", "訪客丙"]),
    );
  });

  it("clears amounts and flashes after successful submit", () => {
    const onSaved = vi.fn();
    const { result } = renderHook(
      () =>
        useLedgerExpenseFormState({
          ledgerId: "led-1",
          user: { id: "u1", nickname: "甲", email: "a@b.c" },
          onSaved,
        }),
      { wrapper: createQueryClientWrapper() },
    );

    act(() => {
      result.current.onTwdChange("100");
      result.current.setPayRows([
        { rowKey: "a", user_id: "u1", amount: "100" },
      ]);
      result.current.setShareRows([
        { rowKey: "b", user_id: "u1", amount: "100" },
      ]);
    });

    act(() => {
      result.current.handleSubmit({
        preventDefault: () => {},
      } as React.FormEvent);
    });

    expect(onSaved).toHaveBeenCalled();
    expect(result.current.flash).toBe(true);
    expect(result.current.amountTwd).toBe("");
    expect(result.current.receipts).toEqual([]);
    expect(
      useFinanceStore
        .getState()
        .ledgerExpenses.some((e) => e.amount_twd === 100),
    ).toBe(true);
  });
});
