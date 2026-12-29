import { describe, expect, it } from "vitest";
import {
  buildFundingSelectGroups,
  canDeleteBank,
  clampStatementDay,
  fundingLocationFromTank,
  kindFromLegacyTankType,
  listInvestmentFunding,
  listPayableFunding,
  listTransferEligible,
  normalizeBank,
  normalizeFundingLocation,
  shouldShowBalanceSummary,
  validateCreditCardLast4Input,
  validateFundingForBank,
} from "@/shared/model/finance/fundingKinds";
import type { FundingLocation } from "@/shared/model/finance/types";

function loc(
  partial: Partial<FundingLocation> & {
    id: string;
    kind: FundingLocation["kind"];
  },
): FundingLocation {
  return normalizeFundingLocation({
    name: partial.name || partial.id,
    currency: "TWD",
    can_pay: 1,
    ...partial,
  });
}

describe("fundingKinds", () => {
  it("validateCreditCardLast4Input requires exactly 4 digits when non-empty", () => {
    expect(validateCreditCardLast4Input("")).toBeNull();
    expect(validateCreditCardLast4Input("   ")).toBeNull();
    expect(validateCreditCardLast4Input("1234")).toBeNull();
    expect(validateCreditCardLast4Input("12a34")).toBeNull();
    expect(validateCreditCardLast4Input("12")).toBe("卡號末四碼須為 4 位數字");
    expect(validateCreditCardLast4Input("12345")).toBe(
      "卡號末四碼須為 4 位數字",
    );
  });

  it("clampStatementDay handles short months", () => {
    expect(clampStatementDay(2026, 2, 31)).toBe(28);
    expect(clampStatementDay(2024, 2, 31)).toBe(29);
    expect(clampStatementDay(2026, 4, 31)).toBe(30);
    expect(clampStatementDay(2026, 1, 15)).toBe(15);
  });

  it("listPayableFunding excludes non-payable other", () => {
    const list = [
      loc({ id: "cash", kind: "cash" }),
      loc({ id: "card", kind: "credit_card", bank_id: "b1" }),
      loc({ id: "watch", kind: "other", can_pay: 0 }),
      loc({ id: "wallet", kind: "other", can_pay: 1 }),
    ];
    const ids = listPayableFunding(list).map((l) => l.id);
    expect(ids).toEqual(["cash", "card", "wallet"]);
  });

  it("buildFundingSelectGroups groups by bank", () => {
    const banks = [normalizeBank({ id: "b1", name: "國泰" })];
    const list = [
      loc({ id: "cash", kind: "cash" }),
      loc({ id: "acc", kind: "bank_account", bank_id: "b1", name: "活存" }),
      loc({ id: "card", kind: "credit_card", bank_id: "b1", name: "卡" }),
      loc({ id: "watch", kind: "other", can_pay: 0 }),
    ];
    const groups = buildFundingSelectGroups(listPayableFunding(list), banks);
    expect(groups.map((g) => g.label)).toEqual(["國泰", "其他"]);
    expect(groups[0].options.map((o) => o.value)).toEqual(["acc", "card"]);
    expect(groups[1].options.map((o) => o.value)).toEqual(["cash"]);
  });

  it("listTransferEligible same currency non-card only", () => {
    const list = [
      loc({ id: "cash", kind: "cash", currency: "TWD" }),
      loc({ id: "acc", kind: "bank_account", bank_id: "b1", currency: "TWD" }),
      loc({ id: "usd", kind: "bank_account", bank_id: "b1", currency: "USD" }),
      loc({ id: "card", kind: "credit_card", bank_id: "b1", currency: "TWD" }),
    ];
    expect(listTransferEligible(list, "cash").map((l) => l.id)).toEqual([
      "acc",
    ]);
    expect(listTransferEligible(list, "card")).toEqual([]);
  });

  it("listInvestmentFunding is cash and bank_account", () => {
    const list = [
      loc({ id: "cash", kind: "cash" }),
      loc({ id: "acc", kind: "bank_account", bank_id: "b1" }),
      loc({ id: "card", kind: "credit_card", bank_id: "b1" }),
      loc({ id: "o", kind: "other", can_pay: 1 }),
    ];
    expect(listInvestmentFunding(list).map((l) => l.id)).toEqual([
      "cash",
      "acc",
    ]);
  });

  it("shouldShowBalanceSummary hides credit cards", () => {
    expect(
      shouldShowBalanceSummary(
        loc({ id: "c", kind: "credit_card", bank_id: "b" }),
      ),
    ).toBe(false);
    expect(shouldShowBalanceSummary(loc({ id: "a", kind: "cash" }))).toBe(true);
  });

  it("validateFundingForBank and canDeleteBank", () => {
    const banks = [normalizeBank({ id: "b1", name: "國泰" })];
    const ok = loc({ id: "a", kind: "bank_account", bank_id: "b1" });
    expect(validateFundingForBank(ok, banks)).toBeNull();
    expect(
      validateFundingForBank(
        loc({ id: "x", kind: "bank_account", bank_id: null }),
        banks,
      ),
    ).toBeTruthy();
    expect(canDeleteBank("b1", [ok])).toBe(false);
    expect(canDeleteBank("b1", [])).toBe(true);
  });

  it("kindFromLegacyTankType and fundingLocationFromTank", () => {
    expect(kindFromLegacyTankType("credit_card")).toBe("credit_card");
    const fl = fundingLocationFromTank(
      {
        id: "t1",
        name: "富邦卡",
        type: "credit_card",
        balance: 0,
        currency: "TWD",
        updated_at: 1,
        is_deleted: 0,
      },
      "b1",
    );
    expect(fl.kind).toBe("credit_card");
    expect(fl.bank_id).toBe("b1");
  });

  it("normalizeBank keeps only live fields and drops leftover parse keys", () => {
    const bank = normalizeBank({
      id: "b1",
      name: "  中信  ",
      typical_statement_day: null,
      statement_rules_text: "drop me",
      statement_hints_json: '{"parser":"regex"}',
      updated_at: 42,
      is_deleted: 0,
    } as Parameters<typeof normalizeBank>[0] & {
      statement_rules_text: string;
      statement_hints_json: string;
    });
    expect(bank).toEqual({
      id: "b1",
      name: "中信",
      typical_statement_day: null,
      updated_at: 42,
      is_deleted: 0,
    });
    expect(bank).not.toHaveProperty("statement_rules_text");
    expect(bank).not.toHaveProperty("statement_hints_json");
  });
});
