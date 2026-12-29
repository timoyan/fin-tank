import { describe, expect, it } from "vitest";
import { applyProjectedBalances } from "@/shared/model/finance/fundingBalances";
import type { FundingLocation, Tank } from "@/shared/model/finance/types";

function loc(
  partial: Partial<FundingLocation> & Pick<FundingLocation, "id" | "kind">,
): FundingLocation {
  return {
    name: partial.name ?? partial.id,
    bank_id: null,
    currency: "TWD",
    balance: 0,
    card_last4: null,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

describe("applyProjectedBalances", () => {
  it("overwrites static zero with projected non-zero", () => {
    const locations = [
      loc({ id: "a1", kind: "bank_account", balance: 0 }),
      loc({ id: "cash1", kind: "cash", balance: 0 }),
    ];
    const projected: Pick<Tank, "id" | "balance">[] = [
      { id: "a1", balance: 1500 },
      { id: "cash1", balance: 200 },
    ];
    const out = applyProjectedBalances(locations, projected);
    expect(out.find((l) => l.id === "a1")?.balance).toBe(1500);
    expect(out.find((l) => l.id === "cash1")?.balance).toBe(200);
    expect(locations[0].balance).toBe(0);
  });

  it("uses 0 when projection id is missing", () => {
    const locations = [loc({ id: "orphan", kind: "other", balance: 99 })];
    const out = applyProjectedBalances(locations, [
      { id: "other", balance: 1 },
    ]);
    expect(out[0].balance).toBe(0);
    expect(locations[0].balance).toBe(99);
  });

  it("overwrites non-TWD currency balance from projection", () => {
    const locations = [
      loc({
        id: "usd1",
        kind: "bank_account",
        currency: "USD",
        balance: 0,
      }),
    ];
    const out = applyProjectedBalances(locations, [
      { id: "usd1", balance: 420.5 },
    ]);
    expect(out[0].balance).toBe(420.5);
    expect(out[0].currency).toBe("USD");
  });
});
