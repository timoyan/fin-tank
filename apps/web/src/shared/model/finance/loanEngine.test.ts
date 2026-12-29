import { describe, expect, it } from "vitest";
import {
  currentLoanRatePct,
  enumerateLoanDueDates,
  inferAnnualRatePct,
  isInGrace,
  loanPaymentTxId,
  monthsBetweenInclusive,
  rateOnDate,
  runDueLoanPayments,
  splitPayment,
} from "@/shared/model/finance/loanEngine";
import type {
  Loan,
  LoanRatePeriod,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

const baseLoan = (over: Partial<Loan> = {}): Loan => ({
  id: "loan1",
  name: "測試房貸",
  kind: "mortgage",
  currency: "TWD",
  original_principal: 1_000_000,
  balance: 1_000_000,
  payment_amount: 10_000,
  term_months: 240,
  payment_day: 5,
  debit_funding_id: "tank_cash",
  interest_category_id: "cat_int",
  principal_category_id: "cat_prin",
  fee_category_id: null,
  start_date: "2026-01-01",
  end_date: "2026-12-31",
  grace_end_date: null,
  debit_from_date: "2026-01-01",
  status: "open",
  note: null,
  updated_at: 1,
  is_deleted: 0,
  ...over,
});

describe("inferAnnualRatePct / monthsBetween", () => {
  it("infers rate for known amortizing case", () => {
    // P=100000, n=12, r_month≈0.005 → A ≈ 8606.64
    const A = 8606.64;
    const pct = inferAnnualRatePct(100_000, A, 12);
    expect(pct).not.toBeNull();
    if (pct == null) throw new Error("expected inferred rate");
    expect(pct).toBeGreaterThan(5.5);
    expect(pct).toBeLessThan(6.5);
  });

  it("returns null when payment too low", () => {
    expect(inferAnnualRatePct(100_000, 100, 12)).toBeNull();
  });

  it("monthsBetweenInclusive", () => {
    expect(monthsBetweenInclusive("2026-01-15", "2026-01-20")).toBe(1);
    expect(monthsBetweenInclusive("2026-01-01", "2026-12-01")).toBe(12);
  });
});

describe("splitPayment and grace", () => {
  it("splits interest and principal", () => {
    const { interest, principal } = splitPayment(120_000, 10_000, 12, false);
    // monthly rate 1% → interest 1200
    expect(interest).toBe(1200);
    expect(principal).toBe(8800);
  });

  it("grace: interest only", () => {
    const { interest, principal } = splitPayment(120_000, 10_000, 12, true);
    expect(interest).toBe(1200);
    expect(principal).toBe(0);
  });

  it("isInGrace", () => {
    const loan = baseLoan({ grace_end_date: "2026-03-31" });
    expect(isInGrace(loan, "2026-02-05")).toBe(true);
    expect(isInGrace(loan, "2026-04-05")).toBe(false);
  });
});

describe("rateOnDate", () => {
  it("picks latest effective period without rewriting old", () => {
    const periods: LoanRatePeriod[] = [
      {
        id: "r1",
        loan_id: "loan1",
        effective_from: "2026-01-01",
        annual_rate_pct: 2,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "r2",
        loan_id: "loan1",
        effective_from: "2026-06-01",
        annual_rate_pct: 3,
        updated_at: 2,
        is_deleted: 0,
      },
    ];
    expect(rateOnDate(periods, "loan1", "2026-03-01")).toBe(2);
    expect(rateOnDate(periods, "loan1", "2026-06-01")).toBe(3);
    expect(currentLoanRatePct(periods, "loan1", "2026-07-01")).toBe(3);
  });
});

describe("enumerateLoanDueDates", () => {
  it("clamps short months", () => {
    const loan = baseLoan({
      payment_day: 31,
      start_date: "2026-01-01",
      end_date: "2026-03-31",
    });
    const dates = enumerateLoanDueDates(loan, "2026-01-01", "2026-03-31");
    expect(dates).toContain("2026-01-31");
    expect(dates).toContain("2026-02-28");
    expect(dates).toContain("2026-03-31");
  });
});

describe("runDueLoanPayments", () => {
  it("posts interest+principal with deterministic ids; grace skips principal", () => {
    const loan = baseLoan({
      balance: 120_000,
      payment_amount: 10_000,
      start_date: "2026-02-01",
      end_date: "2026-02-28",
      payment_day: 5,
      grace_end_date: "2026-02-28",
      debit_from_date: "2026-02-01",
    });
    let loans = [loan];
    let txs: Transaction[] = [];
    const periods: LoanRatePeriod[] = [
      {
        id: "r1",
        loan_id: loan.id,
        effective_from: "2026-02-01",
        annual_rate_pct: 12,
        updated_at: 1,
        is_deleted: 0,
      },
    ];

    const getState = (): SystemState =>
      ({
        loans,
        loanRatePeriods: periods,
        transactions: txs,
      }) as SystemState;

    const result = runDueLoanPayments(
      {
        getState,
        saveTransaction: (tx) => {
          txs = [...txs, { ...tx, updated_at: 1 }];
        },
        patchLoan: (l) => {
          loans = loans.map((x) => (x.id === l.id ? l : x));
        },
      },
      "2026-02-10",
    );

    expect(result.posted).toBeGreaterThanOrEqual(1);
    const intId = loanPaymentTxId(loan.id, "2026-02-05", "interest");
    const prinId = loanPaymentTxId(loan.id, "2026-02-05", "principal");
    expect(txs.some((t) => t.id === intId)).toBe(true);
    expect(txs.some((t) => t.id === prinId)).toBe(false);
    expect(loans[0].balance).toBe(120_000);

    // idempotent
    const again = runDueLoanPayments(
      {
        getState,
        saveTransaction: (tx) => {
          txs = [...txs, { ...tx, updated_at: 1 }];
        },
        patchLoan: (l) => {
          loans = loans.map((x) => (x.id === l.id ? l : x));
        },
      },
      "2026-02-10",
    );
    expect(again.posted).toBe(0);
  });

  it("does not backfill dues before debit_from_date", () => {
    const loan = baseLoan({
      balance: 120_000,
      payment_amount: 10_000,
      start_date: "2020-01-01",
      end_date: "2030-12-31",
      payment_day: 5,
      debit_from_date: "2026-03-01",
      grace_end_date: null,
    });
    let loans = [loan];
    let txs: Transaction[] = [];
    const periods: LoanRatePeriod[] = [
      {
        id: "r1",
        loan_id: loan.id,
        effective_from: "2020-01-01",
        annual_rate_pct: 12,
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const getState = (): SystemState =>
      ({
        loans,
        loanRatePeriods: periods,
        transactions: txs,
      }) as SystemState;

    const result = runDueLoanPayments(
      {
        getState,
        saveTransaction: (tx) => {
          txs = [...txs, { ...tx, updated_at: 1 }];
        },
        patchLoan: (l) => {
          loans = loans.map((x) => (x.id === l.id ? l : x));
        },
      },
      "2026-03-10",
    );

    expect(result.posted).toBeGreaterThanOrEqual(1);
    expect(
      txs.some(
        (t) => t.id === loanPaymentTxId(loan.id, "2026-02-05", "interest"),
      ),
    ).toBe(false);
    expect(
      txs.some(
        (t) => t.id === loanPaymentTxId(loan.id, "2026-03-05", "interest"),
      ),
    ).toBe(true);
    expect(loans[0].balance).toBeLessThan(120_000);
  });

  it("posts principal after grace and reduces balance", () => {
    const loan = baseLoan({
      balance: 120_000,
      payment_amount: 10_000,
      start_date: "2026-02-01",
      end_date: "2026-02-28",
      payment_day: 5,
      debit_from_date: "2026-02-01",
      grace_end_date: null,
    });
    let loans = [loan];
    let txs: Transaction[] = [];
    const periods: LoanRatePeriod[] = [
      {
        id: "r1",
        loan_id: loan.id,
        effective_from: "2026-02-01",
        annual_rate_pct: 12,
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const getState = (): SystemState =>
      ({
        loans,
        loanRatePeriods: periods,
        transactions: txs,
      }) as SystemState;

    runDueLoanPayments(
      {
        getState,
        saveTransaction: (tx) => {
          txs = [...txs, { ...tx, updated_at: 1 }];
        },
        patchLoan: (l) => {
          loans = loans.map((x) => (x.id === l.id ? l : x));
        },
      },
      "2026-02-10",
    );

    expect(
      txs.some(
        (t) => t.id === loanPaymentTxId(loan.id, "2026-02-05", "principal"),
      ),
    ).toBe(true);
    expect(loans[0].balance).toBe(120_000 - 8800);
  });
});
