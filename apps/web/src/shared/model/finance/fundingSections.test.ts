import { describe, expect, it } from "vitest";
import { shouldShowBalanceSummary } from "@/shared/model/finance/fundingKinds";
import { groupFundingByBankAndOther } from "@/shared/model/finance/fundingSections";
import type { Bank, FundingLocation } from "@/shared/model/finance/types";

function bank(partial: Partial<Bank> & { id: string; name: string }): Bank {
  return {
    typical_statement_day: null,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function loc(
  partial: Partial<FundingLocation> & {
    id: string;
    kind: FundingLocation["kind"];
  },
): FundingLocation {
  return {
    name: partial.name || partial.id,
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

describe("groupFundingByBankAndOther", () => {
  it("groups accounts under banks and cash/other under 其他", () => {
    const banks = [
      bank({ id: "b1", name: "國泰" }),
      bank({ id: "b2", name: "中信" }),
    ];
    const locs = [
      loc({
        id: "a1",
        kind: "bank_account",
        bank_id: "b1",
        name: "活存",
        balance: 100,
      }),
      loc({
        id: "c1",
        kind: "credit_card",
        bank_id: "b1",
        name: "卡",
        card_last4: "1234",
      }),
      loc({
        id: "a2",
        kind: "bank_account",
        bank_id: "b2",
        name: "外幣",
        balance: 50,
      }),
      loc({ id: "cash", kind: "cash", name: "身上現金", balance: 20 }),
      loc({ id: "ot", kind: "other", name: "悠遊", balance: 5 }),
    ];
    const result = groupFundingByBankAndOther(banks, locs);
    expect(result.banks).toHaveLength(2);
    expect(result.banks[0].bank.name).toBe("國泰");
    expect(result.banks[0].locations.map((l) => l.id)).toEqual(["a1", "c1"]);
    expect(result.banks[1].locations.map((l) => l.id)).toEqual(["a2"]);
    expect(result.other?.locations.map((l) => l.id)).toEqual(["cash", "ot"]);
    expect(shouldShowBalanceSummary(locs[1])).toBe(false);
  });

  it("lists bank accounts before credit cards, keeping each kind's order", () => {
    const banks = [bank({ id: "b1", name: "國泰" })];
    const locs = [
      loc({ id: "c2", kind: "credit_card", bank_id: "b1", name: "後卡" }),
      loc({ id: "a2", kind: "bank_account", bank_id: "b1", name: "外幣" }),
      loc({ id: "c1", kind: "credit_card", bank_id: "b1", name: "先卡" }),
      loc({ id: "a1", kind: "bank_account", bank_id: "b1", name: "活存" }),
    ];
    const result = groupFundingByBankAndOther(banks, locs);
    expect(result.banks[0].locations.map((l) => l.id)).toEqual([
      "a2",
      "a1",
      "c2",
      "c1",
    ]);
  });

  it("keeps empty active bank sections", () => {
    const banks = [bank({ id: "b1", name: "空行" })];
    const result = groupFundingByBankAndOther(banks, []);
    expect(result.banks).toHaveLength(1);
    expect(result.banks[0].isEmpty).toBe(true);
    expect(result.other).toBeNull();
  });

  it("omits 其他 when no cash/other", () => {
    const banks = [bank({ id: "b1", name: "國泰" })];
    const locs = [
      loc({ id: "a1", kind: "bank_account", bank_id: "b1", name: "活存" }),
    ];
    const result = groupFundingByBankAndOther(banks, locs);
    expect(result.other).toBeNull();
  });

  it("omits deleted banks and orphan accounts/cards (FR-002c)", () => {
    const banks = [
      bank({ id: "b1", name: "存活", is_deleted: 0 }),
      bank({ id: "b2", name: "已刪", is_deleted: 1 }),
    ];
    const locs = [
      loc({ id: "a1", kind: "bank_account", bank_id: "b1", name: "活存" }),
      loc({
        id: "orphan-del",
        kind: "bank_account",
        bank_id: "b2",
        name: "孤兒-刪銀行",
      }),
      loc({
        id: "orphan-null",
        kind: "credit_card",
        bank_id: null,
        name: "孤兒-無銀行",
      }),
      loc({
        id: "orphan-miss",
        kind: "credit_card",
        bank_id: "nope",
        name: "孤兒-無效 id",
      }),
      loc({ id: "cash", kind: "cash", name: "現金" }),
    ];
    const result = groupFundingByBankAndOther(banks, locs);
    expect(result.banks.map((s) => s.bank.id)).toEqual(["b1"]);
    expect(result.banks[0].locations.map((l) => l.id)).toEqual(["a1"]);
    const allIds = [
      ...result.banks.flatMap((s) => s.locations.map((l) => l.id)),
      ...(result.other?.locations.map((l) => l.id) || []),
    ];
    expect(allIds).toEqual(["a1", "cash"]);
    expect(allIds).not.toContain("orphan-del");
    expect(allIds).not.toContain("orphan-null");
    expect(allIds).not.toContain("orphan-miss");
  });
});
