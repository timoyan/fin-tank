import { describe, expect, it } from "vitest";
import { calcBillPaymentMonthSummary } from "./billPaymentStats";
import type { Bank, BankBillPayment } from "./types";

describe("calcBillPaymentMonthSummary", () => {
  const banks: Bank[] = [
    {
      id: "b1",
      name: "Bank A",
      typical_statement_day: null,
      updated_at: 0,
      is_deleted: 0,
    },
    {
      id: "b2",
      name: "Bank B",
      typical_statement_day: null,
      updated_at: 0,
      is_deleted: 0,
    },
  ];

  it("should handle empty list", () => {
    const result = calcBillPaymentMonthSummary([], banks, "2026-08");
    expect(result.rows).toHaveLength(0);
    expect(result.grand_total).toBe(0);
  });

  it("should sum single bank single payment", () => {
    const payments: BankBillPayment[] = [
      {
        id: "1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 100,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 1,
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const result = calcBillPaymentMonthSummary(payments, banks, "2026-08");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      bank_id: "b1",
      bank_name: "Bank A",
      total_twd: 100,
    });
    expect(result.grand_total).toBe(100);
  });

  it("should sum single bank multiple payments", () => {
    const payments: BankBillPayment[] = [
      {
        id: "1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 100,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 1,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "2",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 200,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 2,
        updated_at: 2,
        is_deleted: 0,
      },
    ];
    const result = calcBillPaymentMonthSummary(payments, banks, "2026-08");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].total_twd).toBe(300);
    expect(result.grand_total).toBe(300);
  });

  it("should handle cross banks", () => {
    const payments: BankBillPayment[] = [
      {
        id: "1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 100,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 1,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "2",
        user_id: "u1",
        bank_id: "b2",
        bill_year_month: "2026-08",
        amount: 50,
        currency: "TWD",
        debit_funding_id: "f2",
        paid_at: 2,
        updated_at: 2,
        is_deleted: 0,
      },
    ];
    const result = calcBillPaymentMonthSummary(payments, banks, "2026-08");
    expect(result.rows).toHaveLength(2);
    expect(result.grand_total).toBe(150);
  });

  it("should filter by yearMonth", () => {
    const payments: BankBillPayment[] = [
      {
        id: "1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 100,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 1,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "2",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-07",
        amount: 50,
        currency: "TWD",
        debit_funding_id: "f2",
        paid_at: 2,
        updated_at: 2,
        is_deleted: 0,
      },
    ];
    const result = calcBillPaymentMonthSummary(payments, banks, "2026-08");
    expect(result.rows).toHaveLength(1);
    expect(result.grand_total).toBe(100);
  });

  it("should exclude is_deleted=1", () => {
    const payments: BankBillPayment[] = [
      {
        id: "1",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 100,
        currency: "TWD",
        debit_funding_id: "f1",
        paid_at: 1,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "2",
        user_id: "u1",
        bank_id: "b1",
        bill_year_month: "2026-08",
        amount: 50,
        currency: "TWD",
        debit_funding_id: "f2",
        paid_at: 2,
        updated_at: 2,
        is_deleted: 1,
      },
    ];
    const result = calcBillPaymentMonthSummary(payments, banks, "2026-08");
    expect(result.rows).toHaveLength(1);
    expect(result.grand_total).toBe(100);
  });
});
