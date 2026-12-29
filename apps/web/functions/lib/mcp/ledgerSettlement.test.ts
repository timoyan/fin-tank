/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  type LedgerSettlementInput,
  ledgerBookTotals,
  ledgerSettlement,
} from "./ledgerSettlement";

function expense(
  partial: Partial<LedgerSettlementInput> & { id?: string },
): LedgerSettlementInput {
  return {
    ledger_id: "L1",
    is_deleted: 0,
    entry_type: "expense",
    pay_splits: [],
    cost_shares: [],
    ...partial,
  };
}

describe("ledgerSettlement", () => {
  it("skips income, deleted, other ledgers, and empty cost_shares", () => {
    const result = ledgerSettlement(
      [
        expense({
          pay_splits: [{ user_id: "a", amount_twd: 100 }],
          cost_shares: [{ user_id: "b", amount_twd: 100 }],
        }),
        expense({
          entry_type: "income",
          pay_splits: [{ user_id: "a", amount_twd: 50 }],
          cost_shares: [{ user_id: "b", amount_twd: 50 }],
        }),
        expense({
          is_deleted: 1,
          pay_splits: [{ user_id: "a", amount_twd: 200 }],
          cost_shares: [{ user_id: "b", amount_twd: 200 }],
        }),
        expense({
          ledger_id: "L2",
          pay_splits: [{ user_id: "a", amount_twd: 300 }],
          cost_shares: [{ user_id: "b", amount_twd: 300 }],
        }),
        expense({
          pay_splits: [{ user_id: "a", amount_twd: 400 }],
          cost_shares: [],
        }),
      ],
      "L1",
    );

    expect(result.rows).toEqual([
      { user_id: "a", paid: 100, share: 0, net: 100 },
      { user_id: "b", paid: 0, share: 100, net: -100 },
    ]);
    expect(result.expense_count).toBe(1);
    expect(result.skipped_legacy_count).toBe(1);
  });

  it("hydrates legacy payer_user_id when pay_splits is empty", () => {
    const result = ledgerSettlement(
      [
        expense({
          amount_twd: 200,
          fee_twd: 10,
          payer_user_id: "a",
          pay_splits: [],
          cost_shares: [
            { user_id: "a", amount_twd: 105 },
            { user_id: "b", amount_twd: 105 },
          ],
        }),
      ],
      "L1",
    );

    expect(result.rows).toEqual([
      { user_id: "a", paid: 210, share: 105, net: 105 },
      { user_id: "b", paid: 0, share: 105, net: -105 },
    ]);
    expect(result.expense_count).toBe(1);
    expect(result.skipped_legacy_count).toBe(0);
  });

  it("uses the ledger card net: income minus expense, fee on expenses only", () => {
    const totals = ledgerBookTotals(
      [
        expense({
          amount_twd: 100,
          fee_twd: 10,
          cost_shares: [{ user_id: "a", amount_twd: 110 }],
        }),
        expense({ entry_type: "income", amount_twd: 40, fee_twd: 9 }),
        expense({ is_deleted: 1, amount_twd: 999 }),
        expense({ ledger_id: "L2", amount_twd: 999 }),
        expense({ amount_twd: 5 }),
      ],
      "L1",
    );
    expect(totals).toEqual({
      count: 3,
      expense_twd: 115,
      income_twd: 40,
      net_twd: -75,
    });
  });
});
