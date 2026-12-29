import { describe, expect, it } from "vitest";
import {
  evenSplitAmounts,
  hydrateLedgerSplits,
  ledgerExpenseCostTwd,
  parseMoneySplits,
  primaryPayerUserId,
  serializeMoneySplits,
  splitsSumEqualsCost,
  sumSplitAmounts,
  validateLedgerSplits,
} from "@/shared/model/finance/ledgerSplits";
import { getLedgerSettlement } from "@/shared/model/finance/projections";
import type { LedgerExpense } from "@/shared/model/finance/types";

describe("ledgerSplits", () => {
  it("evenSplitAmounts absorbs remainder on last row", () => {
    const splits = evenSplitAmounts(["a", "b", "c"], 100);
    expect(splits).toEqual([
      { user_id: "a", amount_twd: 33.33 },
      { user_id: "b", amount_twd: 33.33 },
      { user_id: "c", amount_twd: 33.34 },
    ]);
  });

  it("evenSplitAmounts returns [] for empty ids or non-positive cost", () => {
    expect(evenSplitAmounts([], 100)).toEqual([]);
    expect(evenSplitAmounts(["a"], 0)).toEqual([]);
    expect(evenSplitAmounts(["", "a"], 10)).toEqual([
      { user_id: "a", amount_twd: 10 },
    ]);
  });

  it("ledgerExpenseCostTwd includes fee for expense, ignores fee for income", () => {
    expect(
      ledgerExpenseCostTwd({
        entry_type: "expense",
        amount_twd: -100,
        fee_twd: -5,
      }),
    ).toBe(105);
    expect(
      ledgerExpenseCostTwd({
        entry_type: "income",
        amount_twd: 50,
        fee_twd: 9,
      }),
    ).toBe(50);
  });

  it("sumSplitAmounts and splitsSumEqualsCost respect tolerance", () => {
    const splits = [
      { user_id: "a", amount_twd: 33.33 },
      { user_id: "b", amount_twd: 33.33 },
      { user_id: "c", amount_twd: 33.34 },
    ];
    expect(sumSplitAmounts(splits)).toBe(100);
    expect(splitsSumEqualsCost(splits, 100)).toBe(true);
    expect(splitsSumEqualsCost(splits, 100.02)).toBe(false);
  });

  it("parseMoneySplits cleans JSON, camelCase, merges duplicates", () => {
    expect(parseMoneySplits("")).toEqual([]);
    expect(parseMoneySplits("not-json")).toEqual([]);
    expect(parseMoneySplits(null)).toEqual([]);
    expect(
      parseMoneySplits(
        JSON.stringify([
          { userId: "a", amountTwd: 10 },
          { user_id: "a", amount_twd: 5.555 },
          { user_id: "", amount_twd: 9 },
          { amount_twd: 1 },
          null,
        ]),
      ),
    ).toEqual([{ user_id: "a", amount_twd: 15.56 }]);
  });

  it("serializeMoneySplits and primaryPayerUserId", () => {
    expect(serializeMoneySplits([{ user_id: "a", amount_twd: -12.3 }])).toBe(
      JSON.stringify([{ user_id: "a", amount_twd: 12.3 }]),
    );
    expect(primaryPayerUserId([])).toBeNull();
    expect(
      primaryPayerUserId([
        { user_id: "a", amount_twd: 10 },
        { user_id: "b", amount_twd: 40 },
        { user_id: "c", amount_twd: 20 },
      ]),
    ).toBe("b");
  });

  it("hydrates legacy payer_user_id without cost_shares", () => {
    const { pay_splits, cost_shares } = hydrateLedgerSplits({
      entry_type: "expense",
      amount_twd: 3000,
      fee_twd: 0,
      payer_user_id: "u1",
    });
    expect(pay_splits).toEqual([{ user_id: "u1", amount_twd: 3000 }]);
    expect(cost_shares).toEqual([]);
  });

  it("hydrateLedgerSplits clears cost_shares for income", () => {
    const { pay_splits, cost_shares } = hydrateLedgerSplits({
      entry_type: "income",
      amount_twd: 100,
      pay_splits: [{ user_id: "a", amount_twd: 100 }],
      cost_shares: [{ user_id: "b", amount_twd: 100 }],
    });
    expect(pay_splits).toEqual([{ user_id: "a", amount_twd: 100 }]);
    expect(cost_shares).toEqual([]);
  });

  it("validates meal example splits", () => {
    const cost = ledgerExpenseCostTwd({
      entry_type: "expense",
      amount_twd: 3000,
      fee_twd: 0,
    });
    expect(cost).toBe(3000);
    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 3000,
        fee_twd: 0,
        pay_splits: [{ user_id: "payer", amount_twd: 3000 }],
        cost_shares: [
          { user_id: "a", amount_twd: 2000 },
          { user_id: "b", amount_twd: 500 },
          { user_id: "c", amount_twd: 500 },
        ],
      }),
    ).toBeNull();
  });

  it("validateLedgerSplits returns distinct error codes", () => {
    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [],
        cost_shares: [],
      }),
    ).toBe("pay_splits_required");

    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [{ user_id: "a", amount_twd: 50 }],
        cost_shares: [{ user_id: "a", amount_twd: 100 }],
      }),
    ).toBe("pay_splits_sum");

    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [{ user_id: "a", amount_twd: 100 }],
        cost_shares: [],
      }),
    ).toBe("cost_shares_required");

    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [{ user_id: "a", amount_twd: 100 }],
        cost_shares: [{ user_id: "a", amount_twd: 50 }],
      }),
    ).toBe("cost_shares_sum");

    expect(
      validateLedgerSplits({
        entry_type: "income",
        amount_twd: 100,
        pay_splits: [{ user_id: "a", amount_twd: 100 }],
        cost_shares: [{ user_id: "a", amount_twd: 100 }],
      }),
    ).toBe("cost_shares_sum");

    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [{ user_id: "outsider", amount_twd: 100 }],
        cost_shares: [{ user_id: "a", amount_twd: 100 }],
        memberIds: new Set(["a"]),
      }),
    ).toBe("split_user_not_member");

    expect(
      validateLedgerSplits({
        entry_type: "expense",
        amount_twd: 100,
        pay_splits: [{ user_id: "owner", amount_twd: 100 }],
        cost_shares: [{ user_id: "lp_guest", amount_twd: 100 }],
        memberIds: new Set(["owner", "lp_guest"]),
      }),
    ).toBeNull();
  });
});

describe("getLedgerSettlement", () => {
  it("nets paid minus share and skips legacy without shares", () => {
    const base = {
      ledger_id: "L1",
      date: "2026-07-26",
      category_id: "c1",
      entry_type: "expense" as const,
      amount_foreign: 0,
      foreign_currency: null,
      fee_twd: 0,
      description: null,
      payer: null,
      created_by: null,
      receipts: [],
      receipt_url: null,
      voice_note_url: null,
      source: "manual" as const,
      settled_tx_id: null,
      updated_at: 1,
      is_deleted: 0,
    };
    const expenses: LedgerExpense[] = [
      {
        ...base,
        id: "e1",
        amount_twd: 3000,
        payer_user_id: "payer",
        pay_splits: [{ user_id: "payer", amount_twd: 3000 }],
        cost_shares: [
          { user_id: "a", amount_twd: 2000 },
          { user_id: "b", amount_twd: 500 },
          { user_id: "c", amount_twd: 500 },
        ],
      },
      {
        ...base,
        id: "legacy",
        amount_twd: 100,
        payer_user_id: "x",
        pay_splits: [{ user_id: "x", amount_twd: 100 }],
        cost_shares: [],
      },
    ];
    const rows = getLedgerSettlement({ ledgerExpenses: expenses }, "L1");
    expect(rows.find((r) => r.user_id === "payer")?.net).toBe(3000);
    expect(rows.find((r) => r.user_id === "a")?.net).toBe(-2000);
    expect(rows.find((r) => r.user_id === "x")).toBeUndefined();
  });
});
