import { describe, expect, it } from "vitest";
import {
  kindFromLoanTxId,
  listLoanDetailTimeline,
} from "@/shared/model/finance/loanDetail";
import {
  loanPaymentTxId,
  loanPrepayTxId,
} from "@/shared/model/finance/loanEngine";
import type { LoanRatePeriod, Transaction } from "@/shared/model/finance/types";

function period(
  over: Partial<LoanRatePeriod> & Pick<LoanRatePeriod, "id" | "loan_id">,
): LoanRatePeriod {
  return {
    effective_from: "2020-01-01",
    annual_rate_pct: 2,
    updated_at: 1,
    is_deleted: 0,
    ...over,
  };
}

function tx(
  over: Partial<Transaction> & Pick<Transaction, "id" | "date" | "amount">,
): Transaction {
  return {
    category_id: "c1",
    source_funding_id: "cash",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    ...over,
  };
}

describe("listLoanDetailTimeline", () => {
  it("merges rate periods and loan txs newest first", () => {
    const loanId = "loan1";
    const rows = listLoanDetailTimeline({
      loanId,
      ratePeriods: [
        period({
          id: "rp0",
          loan_id: loanId,
          effective_from: "2020-01-01",
          annual_rate_pct: 2.1,
        }),
        period({
          id: "rp1",
          loan_id: loanId,
          effective_from: "2021-06-01",
          annual_rate_pct: 1.9,
        }),
      ],
      transactions: [
        tx({
          id: loanPaymentTxId(loanId, "2021-07-01", "interest"),
          date: "2021-07-01",
          amount: -1000,
        }),
        tx({
          id: loanPaymentTxId(loanId, "2021-07-01", "principal"),
          date: "2021-07-01",
          amount: -5000,
        }),
      ],
    });
    expect(rows.map((r) => r.id)).toEqual([
      loanPaymentTxId(loanId, "2021-07-01", "interest"),
      loanPaymentTxId(loanId, "2021-07-01", "principal"),
      "rp1",
      "rp0",
    ]);
    expect(rows[0].label).toBe("利息");
    expect(rows[2].ratePct).toBe(1.9);
  });

  it("excludes soft-deleted periods and txs; ignores other loans", () => {
    const loanId = "loan1";
    const rows = listLoanDetailTimeline({
      loanId,
      ratePeriods: [
        period({ id: "keep", loan_id: loanId }),
        period({ id: "gone", loan_id: loanId, is_deleted: 1 }),
        period({ id: "other", loan_id: "loan2" }),
      ],
      transactions: [
        tx({
          id: loanPaymentTxId(loanId, "2021-01-01", "interest"),
          date: "2021-01-01",
          amount: -1,
          is_deleted: 1,
        }),
        tx({
          id: loanPaymentTxId("loan2", "2021-01-01", "interest"),
          date: "2021-01-01",
          amount: -2,
        }),
      ],
    });
    expect(rows.map((r) => r.id)).toEqual(["keep"]);
  });

  it("returns at least initial rate when no txs", () => {
    const rows = listLoanDetailTimeline({
      loanId: "loan1",
      ratePeriods: [period({ id: "rp0", loan_id: "loan1" })],
      transactions: [],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("rate");
  });

  it("returns empty when no periods and no loan txs", () => {
    expect(
      listLoanDetailTimeline({
        loanId: "loan1",
        ratePeriods: [],
        transactions: [tx({ id: "cash-1", date: "2021-01-01", amount: -10 })],
      }),
    ).toEqual([]);
  });

  it("classifies prepay ids", () => {
    expect(kindFromLoanTxId(loanPrepayTxId("L", "p1", "principal"), "L")).toBe(
      "prepay_principal",
    );
    expect(kindFromLoanTxId(loanPrepayTxId("L", "p1", "fee"), "L")).toBe(
      "prepay_fee",
    );
  });
});
