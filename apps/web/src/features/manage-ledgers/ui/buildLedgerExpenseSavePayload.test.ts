import { describe, expect, it } from "vitest";
import { setLocale } from "@/shared/i18n";
import {
  type BuildLedgerExpenseSavePayloadInput,
  buildLedgerExpenseSavePayload,
} from "./buildLedgerExpenseSavePayload";
import { emptySplitRow } from "./LedgerSplitEditor";

function baseInput(
  overrides: Partial<BuildLedgerExpenseSavePayloadInput> = {},
): BuildLedgerExpenseSavePayloadInput {
  return {
    ledgerId: "led-1",
    categoryId: "cat-1",
    date: "2026-09-03",
    entryType: "expense",
    amountTwd: "100",
    amountForeign: "",
    foreignCurrency: "JPY",
    feeTwd: "0",
    desc: "",
    payRows: [{ ...emptySplitRow("u1"), amount: "100" }],
    shareRows: [{ ...emptySplitRow("u1"), amount: "100" }],
    ratesMap: { JPY: 4.5 },
    multi: true,
    memberIds: new Set(["u1", "u2"]),
    userId: "u1",
    partyLabelFor: (id) => (id === "u1" ? "甲" : id === "u2" ? "乙" : "—"),
    editing: null,
    draftExpenseId: "texp-draft",
    receipts: [],
    entrySource: "manual",
    isEditing: false,
    ...overrides,
  };
}

describe("buildLedgerExpenseSavePayload", () => {
  it("rejects multi-party when pay sum does not match cost", () => {
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        amountTwd: "100",
        feeTwd: "0",
        payRows: [{ ...emptySplitRow("u1"), amount: "40" }],
        shareRows: [{ ...emptySplitRow("u1"), amount: "100" }],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe("實付合計須等於成本（台幣＋手續費）");
    }
  });

  it("fills solo ledger pay and share automatically", () => {
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        multi: false,
        memberIds: new Set(["u1"]),
        payRows: [emptySplitRow("u1")],
        shareRows: [emptySplitRow("u1")],
        amountTwd: "250",
        feeTwd: "10",
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.expense.fee_twd).toBe(10);
      expect(result.expense.pay_splits).toEqual([
        { user_id: "u1", amount_twd: 260 },
      ]);
      expect(result.expense.cost_shares).toEqual([
        { user_id: "u1", amount_twd: 260 },
      ]);
    }
  });

  it("forces fee=0 and empty cost_shares for income", () => {
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        entryType: "income",
        amountTwd: "80",
        feeTwd: "99",
        payRows: [{ ...emptySplitRow("u1"), amount: "80" }],
        shareRows: [{ ...emptySplitRow("u2"), amount: "80" }],
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.expense.fee_twd).toBe(0);
      expect(result.expense.cost_shares).toEqual([]);
      expect(result.expense.entry_type).toBe("income");
    }
  });

  it("converts foreign amount when TWD blank and rate exists", () => {
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        multi: false,
        amountTwd: "",
        amountForeign: "450",
        foreignCurrency: "JPY",
        ratesMap: { JPY: 4.5 },
        payRows: [emptySplitRow("u1")],
        shareRows: [emptySplitRow("u1")],
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.expense.amount_twd).toBeGreaterThan(0);
      expect(result.expense.amount_foreign).toBe(450);
      expect(result.expense.foreign_currency).toBe("JPY");
      expect(result.appliedTwdDisplay).toBeTruthy();
    }
  });

  it("silently fails when foreign amount needs rate but rate missing", () => {
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        amountTwd: "",
        amountForeign: "100",
        foreignCurrency: "EUR",
        ratesMap: {},
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toBe("");
  });

  it("returns English validation error message when active locale is en", async () => {
    await setLocale("en");
    const result = buildLedgerExpenseSavePayload(
      baseInput({
        amountTwd: "100",
        feeTwd: "0",
        payRows: [{ ...emptySplitRow("u1"), amount: "40" }],
        shareRows: [{ ...emptySplitRow("u1"), amount: "100" }],
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe("Paid total must equal cost (TWD + fee)");
    }
  });
});
