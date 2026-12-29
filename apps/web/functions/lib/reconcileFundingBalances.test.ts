/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  applyBillDebitsToBalances,
  syncPushNeedsBalanceReconcile,
} from "./reconcileFundingBalances";

describe("reconcileFundingBalances helpers", () => {
  it("applyBillDebitsToBalances subtracts TWD bills from debit tank", () => {
    const balances = new Map([
      ["a", 10000],
      ["b", 500],
    ]);
    applyBillDebitsToBalances(
      balances,
      new Map([
        ["a", "TWD"],
        ["b", "TWD"],
      ]),
      [
        { amount: 1581, debit_funding_id: "a" },
        { amount: 0, debit_funding_id: "b" },
        { amount: 99, debit_funding_id: "a", is_deleted: 1 },
      ],
      {},
    );
    expect(balances.get("a")).toBe(8419);
    expect(balances.get("b")).toBe(500);
  });

  it("syncPushNeedsBalanceReconcile only for balance-affecting collections", () => {
    expect(syncPushNeedsBalanceReconcile({ banks: [{ id: "1" }] })).toBe(false);
    expect(
      syncPushNeedsBalanceReconcile({ transactions: [{ id: "t1" }] }),
    ).toBe(true);
    expect(
      syncPushNeedsBalanceReconcile({ fundingLocations: [{ id: "f1" }] }),
    ).toBe(true);
    expect(
      syncPushNeedsBalanceReconcile({ bankBillPayments: [{ id: "p1" }] }),
    ).toBe(true);
  });
});
