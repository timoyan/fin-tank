import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/shared/i18n";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { LedgerExpense } from "@/shared/model/finance/types";
import { withQueryClient } from "@/test/withQueryClient";
import LedgerExpenseForm from "./LedgerExpenseForm";

vi.mock("../api/receiptApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/receiptApi")>();
  return {
    ...actual,
    fetchReceiptUsage: vi.fn(async () => ({
      year_month: "2026-09",
      used_bytes: 0,
      quota_bytes: 100_000_000,
      remaining_bytes: 100_000_000,
      receipts_enabled: true,
    })),
  };
});

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: () => ({
      json: () => Promise.resolve({ ledgerCategories: [] }),
    }),
  },
}));

const editing: LedgerExpense = {
  id: "exp-1",
  ledger_id: "led-1",
  date: "2026-08-15",
  category_id: "cat-1",
  entry_type: "expense",
  amount_twd: 88,
  amount_foreign: 0,
  foreign_currency: null,
  fee_twd: 0,
  description: "便當",
  payer: "甲",
  payer_user_id: "u1",
  pay_splits: [{ user_id: "u1", amount_twd: 88 }],
  cost_shares: [{ user_id: "u1", amount_twd: 88 }],
  created_by: "u1",
  receipts: [],
  receipt_url: null,
  voice_note_url: null,
  source: "manual",
  settled_tx_id: null,
  updated_at: 1,
  is_deleted: 0,
};

describe("LedgerExpenseForm", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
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
  });

  afterEach(() => {
    cleanup();
  });

  it("hydrates editing expense into visible fields", () => {
    render(
      withQueryClient(
        <LedgerExpenseForm
          ledgerId="led-1"
          editing={editing}
          user={{ id: "u1", nickname: "甲", email: "a@b.c" }}
        />,
      ),
    );

    expect(screen.getByDisplayValue("2026-08-15")).toBeTruthy();
    expect(screen.getByDisplayValue("便當")).toBeTruthy();
    expect(screen.getAllByDisplayValue("88").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: "更新" })).toBeTruthy();
  });

  it("hydrates CAD foreign_currency and amount_foreign", () => {
    render(
      withQueryClient(
        <LedgerExpenseForm
          ledgerId="led-1"
          editing={{
            ...editing,
            foreign_currency: "CAD",
            amount_foreign: 50,
          }}
          user={{ id: "u1", nickname: "甲", email: "a@b.c" }}
        />,
      ),
    );

    const currencySelect = screen.getByRole("combobox", {
      name: "外幣",
    }) as HTMLElement;
    expect(currencySelect.textContent).toContain("CAD");
    expect(screen.getByDisplayValue("50")).toBeTruthy();
  });

  it("switches form chrome live to en while keeping user-authored description verbatim", async () => {
    render(
      withQueryClient(
        <LedgerExpenseForm
          ledgerId="led-1"
          editing={editing}
          user={{ id: "u1", nickname: "甲", email: "a@b.c" }}
        />,
      ),
    );

    expect(screen.getByRole("button", { name: "更新" })).toBeTruthy();
    expect(screen.getByDisplayValue("便當")).toBeTruthy();

    await act(async () => {
      await setLocale("en");
    });

    expect(screen.getByRole("button", { name: "Update" })).toBeTruthy();
    expect(screen.getByText("Edit expense")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Currency" })).toBeTruthy();
    // User-authored expense memo stays verbatim
    expect(screen.getByDisplayValue("便當")).toBeTruthy();
  });
});
