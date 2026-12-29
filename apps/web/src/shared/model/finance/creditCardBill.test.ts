import { describe, expect, it } from "vitest";
import {
  formatCreditCardBillDescription,
  pickDefaultCreditCardExpenseCategoryId,
  splitCreditCardBillPayment,
} from "@/shared/model/finance/creditCardBill";

describe("splitCreditCardBillPayment", () => {
  it("splits bill above recorded debt into transfer + expense", () => {
    expect(splitCreditCardBillPayment(10_000, -7_000)).toEqual({
      recordedDebt: 7_000,
      transferAmount: 7_000,
      expenseAmount: 3_000,
    });
  });

  it("transfers only when debt covers the bill", () => {
    expect(splitCreditCardBillPayment(10_000, -10_000)).toEqual({
      recordedDebt: 10_000,
      transferAmount: 10_000,
      expenseAmount: 0,
    });
    expect(splitCreditCardBillPayment(5_000, -10_000)).toEqual({
      recordedDebt: 10_000,
      transferAmount: 5_000,
      expenseAmount: 0,
    });
  });

  it("treats non-negative card balance as zero debt", () => {
    expect(splitCreditCardBillPayment(5_000, 0)).toEqual({
      recordedDebt: 0,
      transferAmount: 0,
      expenseAmount: 5_000,
    });
    expect(splitCreditCardBillPayment(5_000, 200)).toEqual({
      recordedDebt: 0,
      transferAmount: 0,
      expenseAmount: 5_000,
    });
  });
});

describe("formatCreditCardBillDescription", () => {
  it("includes reconciliation amounts and optional note", () => {
    expect(
      formatCreditCardBillDescription({
        billAmount: 10000,
        transferAmount: 7000,
        expenseAmount: 3000,
      }),
    ).toBe("信用卡付帳單 原帳單 10000／沖銷卡債 7000／差額費用 3000");
    expect(
      formatCreditCardBillDescription({
        billAmount: 10000,
        transferAmount: 7000,
        expenseAmount: 3000,
        note: " 國泰 ",
      }),
    ).toBe("信用卡付帳單 原帳單 10000／沖銷卡債 7000／差額費用 3000 國泰");
  });
});

describe("pickDefaultCreditCardExpenseCategoryId", () => {
  it("prefers name containing 信用卡", () => {
    expect(
      pickDefaultCreditCardExpenseCategoryId([
        { id: "a", name: "餐飲", type: "expense" },
        { id: "b", name: "信用卡費用", type: "expense" },
        { id: "c", name: "月薪", type: "income" },
      ]),
    ).toBe("b");
  });
});
