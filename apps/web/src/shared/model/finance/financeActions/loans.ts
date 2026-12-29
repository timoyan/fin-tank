import currency from "currency.js";
import {
  resolveRow,
  softDeleteRow,
  withFundingRow,
} from "@/shared/model/finance/financeActions/seedRow";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceTxCreates } from "@/shared/model/finance/fundingBalance";
import {
  loanPrepayTxId,
  normalizeLoan,
  normalizeLoanRatePeriod,
} from "@/shared/model/finance/loanEngine";
import type { Transaction } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createLoanActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveLoan: (loan) => {
      const now = Date.now();
      const next = normalizeLoan({ ...loan, updated_at: now });
      const list = (get().loans || []).filter((l) => l.id !== next.id);
      list.push(next);
      set({ loans: list });
      requestSyncOnWrite();
    },

    deleteLoan: (id, seed) => {
      const result = softDeleteRow(get().loans || [], id, seed);
      if (!result) return;
      set({ loans: result.next });
      requestSyncOnWrite();
    },

    saveLoanRatePeriod: (period) => {
      const now = Date.now();
      const next = normalizeLoanRatePeriod({ ...period, updated_at: now });
      const list = (get().loanRatePeriods || []).filter(
        (p) => p.id !== next.id,
      );
      list.push(next);
      set({ loanRatePeriods: list });
      requestSyncOnWrite();
    },

    adjustLoanRate: (loanId, effectiveFrom, annualRatePct, loanSeed) => {
      const loan = resolveRow(get().loans || [], loanId, loanSeed);
      if (!loan || loan.is_deleted === 1) return "找不到貸款";
      if (loan.status === "paid_off") return "已還清的貸款不可調息";
      if (!effectiveFrom || effectiveFrom < loan.start_date) {
        return "生效日不可早於貸款起始日";
      }
      if (effectiveFrom > loan.end_date) return "生效日不可晚於貸款迄日";
      const rate = Number(annualRatePct);
      if (!Number.isFinite(rate) || rate < 0) return "利率無效";
      const id = `lrate_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const now = Date.now();
      const period = normalizeLoanRatePeriod({
        id,
        loan_id: loanId,
        effective_from: effectiveFrom,
        annual_rate_pct: rate,
        updated_at: now,
        is_deleted: 0,
      });
      set({
        loanRatePeriods: [...(get().loanRatePeriods || []), period],
      });
      requestSyncOnWrite();
      return null;
    },

    prepayLoan: (input, loanSeed, fundingSeed) => {
      const loan = resolveRow(get().loans || [], input.loanId, loanSeed);
      if (!loan || loan.is_deleted === 1) return "找不到貸款";
      if (loan.status === "paid_off") return "貸款已還清";
      const principal = Math.abs(Number(input.principalAmount) || 0);
      const fee = Math.abs(Number(input.feeAmount) || 0);
      if (!(principal > 0)) return "還本金額須大於 0";
      if (principal > loan.balance + 1e-9) return "還本不可超過餘額";
      if (!loan.principal_category_id || !loan.debit_funding_id) {
        return "缺少還本科目或扣款水箱";
      }
      const date = input.date || new Date().toISOString().split("T")[0];
      const prepayId = String(input.prepayId || "").trim();
      if (!prepayId) return "缺少提前清償 id";
      const principalTxId = loanPrepayTxId(loan.id, prepayId, "principal");
      const feeTxId = loanPrepayTxId(loan.id, prepayId, "fee");
      const txs = get().transactions || [];
      if (txs.some((t) => t.id === principalTxId || t.id === feeTxId)) {
        return "此提前清償已入帳";
      }
      const now = Date.now();
      const newTxs: Transaction[] = [
        {
          id: principalTxId,
          date,
          category_id: loan.principal_category_id,
          amount: -principal,
          source_funding_id: loan.debit_funding_id,
          dest_funding_id: null,
          description: `貸款提前清償還本 ${loan.name}`,
          currency: loan.currency,
          exchange_rate: 1,
          updated_at: now,
          is_deleted: 0,
          kind: "cash",
        },
      ];
      if (fee > 0) {
        const feeCat = loan.fee_category_id || loan.interest_category_id;
        if (!feeCat) return "缺少手續費科目";
        newTxs.push({
          id: feeTxId,
          date,
          category_id: feeCat,
          amount: -fee,
          source_funding_id: loan.debit_funding_id,
          dest_funding_id: null,
          description: `貸款提前清償手續費 ${loan.name}`,
          currency: loan.currency,
          exchange_rate: 1,
          updated_at: now,
          is_deleted: 0,
          kind: "cash",
        });
      }
      const nextBal = Math.max(
        0,
        currency(loan.balance).subtract(principal).value,
      );
      const updatedLoan = {
        ...loan,
        balance: nextBal,
        status: nextBal <= 0 ? ("paid_off" as const) : loan.status,
        updated_at: now,
      };
      const loans = get().loans || [];
      const loanIdx = loans.findIndex((l) => l.id === loan.id);
      const nextLoans =
        loanIdx >= 0
          ? loans.map((l, i) => (i === loanIdx ? updatedLoan : l))
          : [...loans, updatedLoan];

      let locs = get().fundingLocations || [];
      const funding = resolveRow(locs, loan.debit_funding_id, fundingSeed);
      if (funding) locs = withFundingRow(locs, funding);

      set({
        transactions: [...txs, ...newTxs],
        loans: nextLoans,
        fundingLocations: applyFundingBalanceTxCreates(
          { fundingLocations: locs, rates: get().rates },
          newTxs,
          now,
        ),
      });
      requestSyncOnWrite();
      return null;
    },
  };
}
