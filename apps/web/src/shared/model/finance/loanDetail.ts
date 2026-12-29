import {
  loanPaymentTxId,
  loanPrepayTxId,
} from "@/shared/model/finance/loanEngine";
import type {
  CurrencyCode,
  LoanRatePeriod,
  Transaction,
} from "@/shared/model/finance/types";

export type LoanDetailTimelineKind =
  | "rate"
  | "interest"
  | "principal"
  | "prepay_principal"
  | "prepay_fee"
  | "other_loan_tx";

export type LoanDetailTimelineRow = {
  id: string;
  sortDate: string;
  kind: LoanDetailTimelineKind;
  label: string;
  amount: number | null;
  currency: CurrencyCode | null;
  ratePct: number | null;
};

const KIND_ORDER: Record<LoanDetailTimelineKind, number> = {
  rate: 0,
  interest: 1,
  principal: 2,
  prepay_principal: 3,
  prepay_fee: 4,
  other_loan_tx: 5,
};

const KIND_LABEL: Record<LoanDetailTimelineKind, string> = {
  rate: "利率",
  interest: "利息",
  principal: "還本",
  prepay_principal: "提前清償（本金）",
  prepay_fee: "提前清償（手續費）",
  other_loan_tx: "貸款相關",
};

export function loanTxIdPrefix(loanId: string): string {
  return `loantx-${loanId}-`;
}

export function kindFromLoanTxId(
  txId: string,
  loanId: string,
): LoanDetailTimelineKind | null {
  const prefix = loanTxIdPrefix(loanId);
  if (!txId.startsWith(prefix)) return null;
  const rest = txId.slice(prefix.length);
  if (rest.startsWith("prepay-")) {
    if (rest.endsWith("-fee")) return "prepay_fee";
    if (rest.endsWith("-principal")) return "prepay_principal";
    return "other_loan_tx";
  }
  if (rest.endsWith("-interest") || rest === "interest") return "interest";
  // payment ids: `{date}-interest` / `{date}-principal`
  if (rest.includes("-interest")) return "interest";
  if (rest.includes("-principal")) return "principal";
  return "other_loan_tx";
}

/** 單一貸款詳情時間軸：利率沿革＋`loantx-{loanId}-*` 流水 */
export function listLoanDetailTimeline(opts: {
  loanId: string;
  transactions?: Transaction[];
  ratePeriods?: LoanRatePeriod[];
}): LoanDetailTimelineRow[] {
  const loanId = String(opts.loanId || "");
  if (!loanId) return [];

  const rows: LoanDetailTimelineRow[] = [];

  for (const p of opts.ratePeriods || []) {
    if (p.is_deleted === 1) continue;
    if (p.loan_id !== loanId) continue;
    rows.push({
      id: p.id,
      sortDate: p.effective_from || "",
      kind: "rate",
      label: KIND_LABEL.rate,
      amount: null,
      currency: null,
      ratePct: p.annual_rate_pct,
    });
  }

  const prefix = loanTxIdPrefix(loanId);
  for (const tx of opts.transactions || []) {
    if (tx.is_deleted === 1) continue;
    if (!String(tx.id || "").startsWith(prefix)) continue;
    const kind = kindFromLoanTxId(tx.id, loanId) || "other_loan_tx";
    rows.push({
      id: tx.id,
      sortDate: tx.date || "",
      kind,
      label: KIND_LABEL[kind],
      amount: tx.amount,
      currency: tx.currency === "USD" ? "USD" : "TWD",
      ratePct: null,
    });
  }

  rows.sort((a, b) => {
    const d = b.sortDate.localeCompare(a.sortDate);
    if (d !== 0) return d;
    const k = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (k !== 0) return k;
    return a.id.localeCompare(b.id);
  });

  return rows;
}

/** 測試／文件用：決定性 id 與引擎一致 */
export const loanDetailIdHelpers = {
  loanPaymentTxId,
  loanPrepayTxId,
};
