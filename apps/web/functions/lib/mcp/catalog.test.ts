/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  affectsTankBalance,
  amountToTwd,
  type BalanceTx,
  classificationForFunding,
  projectNativeBalances,
} from "./catalog";

function tx(
  partial: Partial<BalanceTx> & Pick<BalanceTx, "id" | "amount">,
): BalanceTx {
  return {
    currency: "TWD",
    exchange_rate: 1,
    source_funding_id: "cash",
    dest_funding_id: null,
    is_deleted: 0,
    kind: "cash",
    ...partial,
  };
}

describe("mcp catalog pure projection", () => {
  it("affectsTankBalance skips deleted and realized", () => {
    expect(affectsTankBalance(tx({ id: "1", amount: -10 }))).toBe(true);
    expect(
      affectsTankBalance(tx({ id: "2", amount: -10, is_deleted: 1 })),
    ).toBe(false);
    expect(
      affectsTankBalance(tx({ id: "3", amount: 5, kind: "realized" })),
    ).toBe(false);
  });

  it("projectNativeBalances: expense signed on source; transfer ±", () => {
    const funding = [
      { id: "a", currency: "TWD" },
      { id: "b", currency: "TWD" },
    ];
    const balances = projectNativeBalances(funding, [
      tx({ id: "e1", amount: -100, source_funding_id: "a" }),
      tx({
        id: "t1",
        amount: 40,
        source_funding_id: "a",
        dest_funding_id: "b",
      }),
    ]);
    expect(balances.get("a")).toBe(-140);
    expect(balances.get("b")).toBe(40);
  });

  it("amountToTwd divides foreign units per 1 TWD", () => {
    expect(amountToTwd(10, "USD", { USD: 0.03 })).toBeCloseTo(333.333, 2);
  });

  it("classificationForFunding: credit_card kind is liability without type row", () => {
    expect(classificationForFunding("credit_card", undefined)).toBe(
      "liability",
    );
    expect(
      classificationForFunding("credit_card", { classification: "asset" }),
    ).toBe("liability");
    expect(classificationForFunding("bank_account", undefined)).toBe("asset");
    expect(
      classificationForFunding("cash", { classification: "liability" }),
    ).toBe("liability");
  });

  it("deleted + realized rows do not change projected balances vs clean fixture (T013)", () => {
    const funding = [
      { id: "tank_1", currency: "TWD" },
      { id: "tank_2", currency: "TWD" },
    ];
    const cleanTxs = [
      tx({ id: "t1", amount: -500, source_funding_id: "tank_1" }),
      tx({ id: "t2", amount: 200, source_funding_id: "tank_2" }),
    ];
    const pollutedTxs = [
      ...cleanTxs,
      tx({
        id: "del_1",
        amount: -9999,
        source_funding_id: "tank_1",
        is_deleted: 1,
      }),
      tx({
        id: "realized_1",
        amount: 8888,
        source_funding_id: "tank_2",
        kind: "realized",
      }),
    ];

    const cleanBalances = projectNativeBalances(funding, cleanTxs);
    const pollutedBalances = projectNativeBalances(funding, pollutedTxs);

    expect(pollutedBalances.get("tank_1")).toBe(cleanBalances.get("tank_1"));
    expect(pollutedBalances.get("tank_2")).toBe(cleanBalances.get("tank_2"));
  });
});
