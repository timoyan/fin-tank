import { describe, expect, it } from "vitest";
import {
  getLedgerSettlement,
  getLedgerTotals,
} from "@/shared/model/finance/projections";
import type { LedgerExpense } from "@/shared/model/finance/types";

function expense(
  overrides: Partial<LedgerExpense> & Pick<LedgerExpense, "id">,
): LedgerExpense {
  return {
    ledger_id: "L1",
    date: "2026-07-26",
    category_id: "cat-food",
    entry_type: "expense",
    amount_twd: 0,
    amount_foreign: 0,
    foreign_currency: null,
    fee_twd: 0,
    description: null,
    payer: null,
    payer_user_id: null,
    pay_splits: [],
    cost_shares: [],
    created_by: null,
    receipts: [],
    receipt_url: null,
    voice_note_url: null,
    source: "manual",
    settled_tx_id: null,
    updated_at: 1,
    is_deleted: 0,
    ...overrides,
  };
}

describe("getLedgerTotals", () => {
  it("returns zeros for empty or missing ledgerExpenses", () => {
    expect(getLedgerTotals({ ledgerExpenses: [] }, "L1")).toEqual({
      count: 0,
      totalTWD: 0,
      expenseTWD: 0,
      incomeTWD: 0,
      netTWD: 0,
      unsettledTWD: 0,
      byCategoryId: {},
    });
    expect(
      getLedgerTotals({ ledgerExpenses: undefined as unknown as [] }, "L1"),
    ).toMatchObject({ count: 0, expenseTWD: 0, incomeTWD: 0, netTWD: 0 });
  });

  it("sums expense (amount+fee), income (amount only), and net", () => {
    const totals = getLedgerTotals(
      {
        ledgerExpenses: [
          expense({
            id: "e1",
            amount_twd: 1000,
            fee_twd: 30,
            category_id: "cat-food",
          }),
          expense({
            id: "i1",
            entry_type: "income",
            amount_twd: 500,
            fee_twd: 99,
            category_id: "cat-refund",
          }),
        ],
      },
      "L1",
    );

    expect(totals.count).toBe(2);
    expect(totals.expenseTWD).toBe(1030);
    expect(totals.totalTWD).toBe(1030); // deprecated alias of expenseTWD
    expect(totals.incomeTWD).toBe(500); // fee ignored for income
    expect(totals.netTWD).toBe(-530);
    expect(totals.byCategoryId).toEqual({
      "cat-food": 1030,
      "cat-refund": 500,
    });
  });

  it("skips deleted rows and other ledgers", () => {
    const totals = getLedgerTotals(
      {
        ledgerExpenses: [
          expense({ id: "keep", amount_twd: 200 }),
          expense({ id: "gone", amount_twd: 999, is_deleted: 1 }),
          expense({ id: "other", ledger_id: "L2", amount_twd: 888 }),
        ],
      },
      "L1",
    );

    expect(totals.count).toBe(1);
    expect(totals.expenseTWD).toBe(200);
    expect(totals.byCategoryId).toEqual({ "cat-food": 200 });
  });

  it("counts unsettled expense only (settled_tx_id / income excluded)", () => {
    const totals = getLedgerTotals(
      {
        ledgerExpenses: [
          expense({ id: "open", amount_twd: 100, fee_twd: 5 }),
          expense({
            id: "settled",
            amount_twd: 400,
            settled_tx_id: "tx-1",
          }),
          expense({
            id: "income",
            entry_type: "income",
            amount_twd: 50,
          }),
        ],
      },
      "L1",
    );

    expect(totals.expenseTWD).toBe(505);
    expect(totals.incomeTWD).toBe(50);
    expect(totals.unsettledTWD).toBe(105);
    expect(totals.netTWD).toBe(-455);
  });

  it("aggregates byCategoryId across multiple entries", () => {
    const totals = getLedgerTotals(
      {
        ledgerExpenses: [
          expense({ id: "a", category_id: "food", amount_twd: 100 }),
          expense({
            id: "b",
            category_id: "food",
            amount_twd: 40,
            fee_twd: 10,
          }),
          expense({
            id: "c",
            category_id: "food",
            entry_type: "income",
            amount_twd: 25,
          }),
          expense({ id: "d", category_id: "transport", amount_twd: 80 }),
        ],
      },
      "L1",
    );

    expect(totals.byCategoryId).toEqual({
      food: 175, // 100 + 50 + 25
      transport: 80,
    });
  });
});

describe("getLedgerSettlement (edge cases)", () => {
  it("skips income, deleted, other ledgers, and empty cost_shares", () => {
    const rows = getLedgerSettlement(
      {
        ledgerExpenses: [
          expense({
            id: "ok",
            amount_twd: 100,
            pay_splits: [{ user_id: "a", amount_twd: 100 }],
            cost_shares: [{ user_id: "b", amount_twd: 100 }],
          }),
          expense({
            id: "income",
            entry_type: "income",
            amount_twd: 50,
            pay_splits: [{ user_id: "a", amount_twd: 50 }],
            cost_shares: [{ user_id: "b", amount_twd: 50 }],
          }),
          expense({
            id: "deleted",
            is_deleted: 1,
            amount_twd: 200,
            pay_splits: [{ user_id: "a", amount_twd: 200 }],
            cost_shares: [{ user_id: "b", amount_twd: 200 }],
          }),
          expense({
            id: "other-ledger",
            ledger_id: "L2",
            amount_twd: 300,
            pay_splits: [{ user_id: "a", amount_twd: 300 }],
            cost_shares: [{ user_id: "b", amount_twd: 300 }],
          }),
          expense({
            id: "legacy-no-shares",
            amount_twd: 400,
            pay_splits: [{ user_id: "a", amount_twd: 400 }],
            cost_shares: [],
          }),
        ],
      },
      "L1",
    );

    expect(rows).toEqual([
      { user_id: "a", paid: 100, share: 0, net: 100 },
      { user_id: "b", paid: 0, share: 100, net: -100 },
    ]);
  });

  it("sorts by net descending and ignores zero/empty bump amounts", () => {
    const rows = getLedgerSettlement(
      {
        ledgerExpenses: [
          expense({
            id: "e1",
            amount_twd: 90,
            pay_splits: [
              { user_id: "payer", amount_twd: 90 },
              { user_id: "", amount_twd: 10 },
              { user_id: "ghost", amount_twd: 0 },
            ],
            cost_shares: [
              { user_id: "owes-more", amount_twd: 60 },
              { user_id: "owes-less", amount_twd: 30 },
            ],
          }),
        ],
      },
      "L1",
    );

    expect(rows.map((r) => r.user_id)).toEqual([
      "payer",
      "owes-less",
      "owes-more",
    ]);
    expect(rows[0]).toMatchObject({ paid: 90, share: 0, net: 90 });
    expect(rows.find((r) => r.user_id === "ghost")).toBeUndefined();
  });

  it("returns empty when ledgerExpenses missing", () => {
    expect(
      getLedgerSettlement({ ledgerExpenses: undefined as unknown as [] }, "L1"),
    ).toEqual([]);
  });
});
