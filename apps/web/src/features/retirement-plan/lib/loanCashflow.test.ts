import { describe, expect, it } from "vitest";
import type { Loan } from "@/shared/model/finance/types";
import { buildLoanCashflowSchedule } from "./loanCashflow";

function makeLoan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: "loan_1",
    name: "房貸",
    kind: "mortgage",
    currency: "TWD",
    original_principal: 5000000,
    balance: 2000000,
    payment_amount: 20000,
    term_months: 240,
    payment_day: 5,
    debit_funding_id: "f1",
    interest_category_id: "c_int",
    principal_category_id: "c_prin",
    fee_category_id: null,
    start_date: "2020-01-01",
    end_date: "2030-06-05",
    grace_end_date: null,
    debit_from_date: "2026-01-01",
    status: "open",
    note: null,
    updated_at: 1,
    is_deleted: 0,
    ...overrides,
  };
}

describe("buildLoanCashflowSchedule", () => {
  it("charges loan payments until payoff year and drops strictly to 0 afterward", () => {
    const schedule = buildLoanCashflowSchedule({
      loans: [makeLoan()],
      rates: { TWD: 1 },
      birthYear: 1990,
      currentYear: 2026,
      currentMonth: 1,
      maxYear: 2040,
    });

    expect(schedule.includedLoans).toHaveLength(1);
    expect(schedule.payoffYears).toEqual([2030]);
    expect(schedule.yearlyPaymentsByYear[2026]).toBe(240000);
    expect(schedule.yearlyPaymentsByYear[2029]).toBe(240000);
    // Payoff year pays 6 months (Jan-Jun 2030)
    expect(schedule.yearlyPaymentsByYear[2030]).toBe(120000);
    // Strictly 0 every year after payoff
    expect(schedule.yearlyPaymentsByYear[2031]).toBeUndefined();
    expect(schedule.yearlyPaymentsByYear[2040]).toBeUndefined();
  });

  it("skips paid_off, deleted, or expired loans cleanly without infinite future cashflows", () => {
    const schedule = buildLoanCashflowSchedule({
      loans: [
        makeLoan({ id: "l_paid", status: "paid_off" }),
        makeLoan({ id: "l_del", is_deleted: 1 }),
        makeLoan({
          id: "l_expired",
          name: "逾期未更新",
          end_date: "2024-12-01",
        }),
      ],
      rates: { TWD: 1 },
      birthYear: 1990,
      currentYear: 2026,
      maxYear: 2035,
    });

    expect(schedule.includedLoans).toHaveLength(0);
    expect(schedule.skippedLoans.map((s) => s.id)).toEqual(["l_expired"]);
    expect(Object.keys(schedule.yearlyPaymentsByYear)).toHaveLength(0);
  });

  it("converts foreign currency loan payments into TWD", () => {
    const schedule = buildLoanCashflowSchedule({
      loans: [
        makeLoan({
          id: "l_usd",
          currency: "USD",
          balance: 10000,
          payment_amount: 1000,
          end_date: "2027-12-01",
        }),
      ],
      rates: { TWD: 1, USD: 0.03125 }, // 1 USD = 32 TWD
      birthYear: 1990,
      currentYear: 2026,
      maxYear: 2030,
    });

    expect(schedule.yearlyPaymentsByYear[2026]).toBe(12 * 32000);
    expect(schedule.yearlyPaymentsByYear[2027]).toBe(12 * 32000);
    expect(schedule.yearlyPaymentsByYear[2028]).toBeUndefined();
  });
});
