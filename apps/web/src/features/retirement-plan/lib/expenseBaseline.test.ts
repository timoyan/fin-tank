import { describe, expect, it } from "vitest";
import {
  computeExpenseBaselineFromYearStats,
  computeRecentLivingExpenseBaseline,
} from "./expenseBaseline";

describe("computeRecentLivingExpenseBaseline", () => {
  it("averages daily expenses while excluding investment P&L, transfers, and loan payments", () => {
    const res = computeRecentLivingExpenseBaseline({
      groups: [
        {
          id: "g_food",
          name: "飲食",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "g_inv",
          name: "投資",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "c_meal",
          group_id: "g_food",
          name: "餐飲",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "c_stock",
          group_id: "g_inv",
          name: "投資損益",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "c_loan_prin",
          group_id: "g_food",
          name: "房貸本金",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      loans: [
        {
          id: "loan1",
          name: "房貸",
          kind: "mortgage",
          currency: "TWD",
          original_principal: 1000000,
          balance: 900000,
          payment_amount: 10000,
          term_months: 120,
          payment_day: 1,
          debit_funding_id: "f1",
          interest_category_id: "c_loan_int",
          principal_category_id: "c_loan_prin",
          fee_category_id: null,
          start_date: "2025-01-01",
          end_date: "2035-01-01",
          grace_end_date: null,
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "t1",
          date: "2026-01-10",
          category_id: "c_meal",
          amount: -30000,
          source_funding_id: "f1",
          dest_funding_id: null,
          description: "吃飯",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t2",
          date: "2026-02-10",
          category_id: "c_meal",
          amount: -50000,
          source_funding_id: "f1",
          dest_funding_id: null,
          description: "吃飯2",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t_inv",
          date: "2026-02-15",
          category_id: "c_stock",
          amount: -99999,
          source_funding_id: "f1",
          dest_funding_id: null,
          description: "買股",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
        },
        {
          id: "t_loan",
          date: "2026-02-20",
          category_id: "c_loan_prin",
          amount: -20000,
          source_funding_id: "f1",
          dest_funding_id: null,
          description: "還房貸",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t_xfer",
          date: "2026-02-22",
          category_id: "c_meal",
          amount: -10000,
          source_funding_id: "f1",
          dest_funding_id: "f2",
          description: "轉帳",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      rates: { TWD: 1 },
      excludeLoans: true,
    });

    expect(res.monthCount).toBe(2);
    expect(res.monthlyAverageTwd).toBe(40000);
    expect(res.excludedLoanTotalTwd).toBe(20000);
  });

  it("computes year-stats fallback excluding loan category outflows when enabled", () => {
    const res = computeExpenseBaselineFromYearStats({
      months: [
        {
          month: "2026-01",
          expense_twd: 55000,
          by_category: [{ category_id: "c_loan_prin", amount_twd: -15000 }],
        },
        {
          month: "2026-02",
          expense_twd: 60000,
          by_category: [{ category_id: "c_loan_prin", amount_twd: -15000 }],
        },
      ],
      loans: [
        {
          id: "l1",
          name: "房貸",
          kind: "mortgage",
          currency: "TWD",
          original_principal: 1000000,
          balance: 900000,
          payment_amount: 15000,
          term_months: 120,
          payment_day: 1,
          debit_funding_id: "f1",
          interest_category_id: "c_loan_int",
          principal_category_id: "c_loan_prin",
          fee_category_id: null,
          start_date: "2025-01-01",
          end_date: "2035-01-01",
          grace_end_date: null,
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      excludeLoans: true,
    });

    expect(res.monthCount).toBe(2);
    expect(res.monthlyAverageTwd).toBe(42500);
    expect(res.excludedLoanTotalTwd).toBe(30000);
  });
});
