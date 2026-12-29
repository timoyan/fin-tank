import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  assertMoneySplitsFieldsStrict,
  expenseCostTwd,
  hydrateSplits,
  parseMoneySplits,
  primaryPayerUserId,
  serializeMoneySplits,
  validateSplits,
} from "./ledgerSplits";

describe("functions/lib/ledgerSplits", () => {
  it("expenseCostTwd adds fee for expense and ignores fee for income", () => {
    expect(expenseCostTwd("expense", 100, 5)).toBe(105);
    expect(expenseCostTwd("income", 100, 5)).toBe(100);
  });

  it("parseMoneySplits merges duplicates and accepts JSON string", () => {
    expect(
      parseMoneySplits(
        JSON.stringify([
          { user_id: "a", amount_twd: 40 },
          { userId: "a", amountTwd: 10 },
          { user_id: "b", amount_twd: 50 },
        ]),
      ),
    ).toEqual([
      { user_id: "a", amount_twd: 50 },
      { user_id: "b", amount_twd: 50 },
    ]);
    expect(parseMoneySplits("not-json")).toEqual([]);
  });

  it("serializeMoneySplits and primaryPayerUserId", () => {
    const splits = [
      { user_id: "a", amount_twd: 30 },
      { user_id: "b", amount_twd: 70 },
    ];
    expect(serializeMoneySplits(splits)).toBe(
      JSON.stringify([
        { user_id: "a", amount_twd: 30 },
        { user_id: "b", amount_twd: 70 },
      ]),
    );
    expect(serializeMoneySplits([])).toBeNull();
    expect(primaryPayerUserId(splits)).toBe("b");
  });

  it("hydrateSplits fills legacy payer and validateSplits checks sums", () => {
    const hydrated = hydrateSplits({
      entry_type: "expense",
      amount_twd: 100,
      fee_twd: 0,
      payer_user_id: "u1",
    });
    expect(hydrated.pay).toEqual([{ user_id: "u1", amount_twd: 100 }]);
    expect(
      validateSplits("expense", hydrated.pay, [], hydrated.cost),
    ).toBeNull();
    expect(
      validateSplits("expense", [{ user_id: "u1", amount_twd: 50 }], [], 100),
    ).toBe("pay_splits must sum to cost");
    expect(
      validateSplits(
        "income",
        [{ user_id: "u1", amount_twd: 100 }],
        [{ user_id: "u1", amount_twd: 100 }],
        100,
      ),
    ).toBe("income must not have cost_shares");
  });

  it("assertMoneySplitsFieldsStrict fails closed on malformed arrays", () => {
    expect(assertMoneySplitsFieldsStrict(undefined, undefined)).toBeNull();
    expect(
      assertMoneySplitsFieldsStrict([{ user_id: "a", amount_twd: 10 }], []),
    ).toBeNull();
    expect(assertMoneySplitsFieldsStrict([{ amount_twd: 10 }], null)).toBe(
      "pay_splits invalid structure",
    );
    expect(
      assertMoneySplitsFieldsStrict(null, [
        { user_id: "a", amount_twd: "x" } as unknown as {
          user_id: string;
          amount_twd: number;
        },
      ]),
    ).toBe("cost_shares invalid structure");
    expect(assertMoneySplitsFieldsStrict("not-json", null)).toBe(
      "pay_splits invalid structure",
    );
  });
});
