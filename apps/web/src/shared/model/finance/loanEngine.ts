import currency from "currency.js";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type {
  Loan,
  LoanKind,
  LoanRatePeriod,
  LoanStatus,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

export function loanPaymentTxId(
  loanId: string,
  date: string,
  part: "interest" | "principal",
): string {
  return `loantx-${loanId}-${date}-${part}`;
}

export function loanPrepayTxId(
  loanId: string,
  prepayId: string,
  part: "principal" | "fee",
): string {
  return `loantx-${loanId}-prepay-${prepayId}-${part}`;
}

export function normalizeLoanKind(raw: unknown): LoanKind {
  if (raw === "mortgage" || raw === "personal_credit" || raw === "other")
    return raw;
  return "other";
}

export function normalizeLoanStatus(raw: unknown): LoanStatus {
  return raw === "paid_off" ? "paid_off" : "open";
}

export function normalizeLoan(
  raw: Partial<Loan> & Record<string, unknown>,
): Loan {
  const paymentDay = Math.round(Number(raw.payment_day) || 1);
  return {
    id: String(raw.id || ""),
    name: String(raw.name || ""),
    kind: normalizeLoanKind(raw.kind),
    currency: raw.currency === "USD" ? "USD" : "TWD",
    original_principal: Number(raw.original_principal) || 0,
    balance: Number(raw.balance) || 0,
    payment_amount: Number(raw.payment_amount) || 0,
    term_months:
      raw.term_months == null
        ? null
        : Math.max(1, Math.round(Number(raw.term_months)) || 1),
    payment_day: Math.min(31, Math.max(1, paymentDay)),
    debit_funding_id: String(raw.debit_funding_id || raw.debit_tank_id || ""),
    interest_category_id: String(raw.interest_category_id || ""),
    principal_category_id: String(raw.principal_category_id || ""),
    fee_category_id: raw.fee_category_id ? String(raw.fee_category_id) : null,
    start_date: String(raw.start_date || ""),
    end_date: String(raw.end_date || ""),
    grace_end_date: raw.grace_end_date ? String(raw.grace_end_date) : null,
    debit_from_date: String(
      raw.debit_from_date || raw.start_date || todayLocalYmd(),
    ),
    status: normalizeLoanStatus(raw.status),
    note: raw.note == null || raw.note === "" ? null : String(raw.note),
    updated_at: Number(raw.updated_at) || 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizeLoanRatePeriod(
  raw: Partial<LoanRatePeriod> & Record<string, unknown>,
): LoanRatePeriod {
  return {
    id: String(raw.id || ""),
    loan_id: String(raw.loan_id || ""),
    effective_from: String(raw.effective_from || ""),
    annual_rate_pct: Number(raw.annual_rate_pct) || 0,
    updated_at: Number(raw.updated_at) || 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

/** 起訖月差（整數月；同月為 1） */
export function monthsBetweenInclusive(
  startYmd: string,
  endYmd: string,
): number {
  const [sy, sm] = startYmd.split("-").map(Number);
  const [ey, em] = endYmd.split("-").map(Number);
  if (![sy, sm, ey, em].every((n) => Number.isFinite(n))) return 0;
  const diff = (ey - sy) * 12 + (em - sm) + 1;
  return Math.max(0, diff);
}

/**
 * 反推年利率％：本息平均 A = P * r(1+r)^n / ((1+r)^n - 1)。
 * 無解回 null。
 */
export function inferAnnualRatePct(
  principal: number,
  payment: number,
  termMonths: number,
): number | null {
  const P = principal;
  const A = payment;
  const n = Math.round(termMonths);
  if (!(P > 0 && A > 0 && n >= 1)) return null;
  if (A * n <= P) return null;

  const f = (r: number) => {
    if (r <= 0) return A - P / n;
    const g = (1 + r) ** n;
    return (P * r * g) / (g - 1) - A;
  };

  let lo = 1e-8;
  let hi = 1;
  let flo = f(lo);
  let fhi = f(hi);
  if (flo * fhi > 0) {
    for (let i = 0; i < 20 && flo * fhi > 0; i++) {
      hi *= 1.5;
      fhi = f(hi);
      if (hi > 5) return null;
    }
    if (flo * fhi > 0) return null;
  }
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.abs(fm) < 1e-10) {
      return Math.round(mid * 12 * 10000) / 100;
    }
    if (flo * fm <= 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  const r = (lo + hi) / 2;
  return Math.round(r * 12 * 10000) / 100;
}

export function rateOnDate(
  periods: LoanRatePeriod[] | undefined,
  loanId: string,
  ymd: string,
): number {
  const active = (periods || [])
    .filter(
      (p) =>
        p.loan_id === loanId &&
        p.is_deleted !== 1 &&
        p.effective_from &&
        p.effective_from <= ymd,
    )
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  return active[0]?.annual_rate_pct ?? 0;
}

export function currentLoanRatePct(
  periods: LoanRatePeriod[] | undefined,
  loanId: string,
  asOfYmd?: string,
): number {
  return rateOnDate(periods, loanId, asOfYmd || todayLocalYmd());
}

export function isInGrace(loan: Loan, date: string): boolean {
  if (!loan.grace_end_date) return false;
  return date >= loan.start_date && date <= loan.grace_end_date;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampDay(year: number, monthIndex: number, day: number): number {
  return Math.min(day, daysInMonth(year, monthIndex));
}

function formatYmd(y: number, mIndex: number, d: number): string {
  const m = String(mIndex + 1).padStart(2, "0");
  const day = String(d).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 列舉 [from,to] 內每月 payment_day（短月改月底）且落在貸款起訖內的日期 */
export function enumerateLoanDueDates(
  loan: Loan,
  fromDate: string,
  toDate: string,
): string[] {
  if (loan.is_deleted === 1 || loan.status === "paid_off") return [];
  const start = loan.start_date > fromDate ? loan.start_date : fromDate;
  const endCap = loan.end_date < toDate ? loan.end_date : toDate;
  if (start > endCap) return [];

  const [sy, sm] = start.split("-").map(Number);
  const [ey, em] = endCap.split("-").map(Number);
  const out: string[] = [];
  let y = sy;
  let m = sm - 1;
  const endY = ey;
  const endM = em - 1;
  while (y < endY || (y === endY && m <= endM)) {
    const dom = clampDay(y, m, loan.payment_day);
    const ymd = formatYmd(y, m, dom);
    if (ymd >= start && ymd <= endCap) out.push(ymd);
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return out;
}

export function splitPayment(
  balance: number,
  paymentAmount: number,
  annualRatePct: number,
  grace: boolean,
): { interest: number; principal: number } {
  const bal = Math.max(0, balance);
  const monthlyRate = annualRatePct / 100 / 12;
  const interest = currency(bal).multiply(monthlyRate).value;
  if (grace) {
    return { interest: Math.max(0, interest), principal: 0 };
  }
  const pay = Math.max(0, paymentAmount);
  if (pay <= interest) {
    return { interest: pay, principal: 0 };
  }
  const principal = Math.min(bal, currency(pay).subtract(interest).value);
  return { interest, principal };
}

export interface LoanEngineDeps {
  getState: () => SystemState;
  saveTransaction: (tx: Omit<Transaction, "updated_at">) => void;
  patchLoan: (loan: Loan) => void;
}

export interface RunDueLoanResult {
  posted: number;
  skipped: number;
  warnings: string[];
}

function hasTxId(txs: Transaction[], id: string): boolean {
  return txs.some((t) => t.id === id);
}

function expenseTx(partial: {
  id: string;
  date: string;
  category_id: string;
  amount: number;
  source_funding_id: string;
  currency: Loan["currency"];
  description: string;
}): Omit<Transaction, "updated_at"> {
  return {
    id: partial.id,
    date: partial.date,
    category_id: partial.category_id,
    amount: -Math.abs(partial.amount),
    source_funding_id: partial.source_funding_id,
    dest_funding_id: null,
    description: partial.description,
    currency: partial.currency,
    exchange_rate: partial.currency === "TWD" ? 1 : 1,
    is_deleted: 0,
    kind: "cash",
  };
}

/** 補登 debit_from_date..asOf 到期期次（不回溯起息日前；寬限只利息） */
export function runDueLoanPayments(
  deps: LoanEngineDeps,
  asOfDate?: string,
): RunDueLoanResult {
  const today = asOfDate || todayLocalYmd();
  const warnings: string[] = [];
  let posted = 0;
  let skipped = 0;

  const loans = (deps.getState().loans || []).filter(
    (l) => l.is_deleted !== 1 && l.status === "open",
  );

  for (const loan of loans) {
    if (!loan.interest_category_id || !loan.principal_category_id) {
      warnings.push(`貸款 ${loan.name || loan.id} 缺少利息／還本科目`);
      continue;
    }
    if (!loan.debit_funding_id) {
      warnings.push(`貸款 ${loan.name || loan.id} 缺少扣款水箱`);
      continue;
    }

    const debitFrom = loan.debit_from_date || loan.start_date || today;
    const dates = enumerateLoanDueDates(loan, debitFrom, today);
    for (const date of dates) {
      let state = deps.getState();
      let current = (state.loans || []).find((l) => l.id === loan.id) || loan;
      if (current.status === "paid_off" || current.balance <= 0) break;

      const rate = rateOnDate(state.loanRatePeriods, loan.id, date);
      const grace = isInGrace(current, date);
      const split = splitPayment(
        current.balance,
        current.payment_amount,
        rate,
        grace,
      );

      const interestId = loanPaymentTxId(loan.id, date, "interest");
      const principalId = loanPaymentTxId(loan.id, date, "principal");
      const txs = state.transactions || [];

      if (split.interest > 0) {
        if (hasTxId(txs, interestId)) {
          skipped += 1;
        } else {
          deps.saveTransaction(
            expenseTx({
              id: interestId,
              date,
              category_id: current.interest_category_id,
              amount: split.interest,
              source_funding_id: current.debit_funding_id,
              currency: current.currency,
              description: `貸款利息 ${current.name}（年利率 ${rate}%）`,
            }),
          );
          posted += 1;
        }
      }

      if (!grace && split.principal > 0) {
        state = deps.getState();
        current = (state.loans || []).find((l) => l.id === loan.id) || current;
        if (hasTxId(state.transactions || [], principalId)) {
          skipped += 1;
        } else {
          deps.saveTransaction(
            expenseTx({
              id: principalId,
              date,
              category_id: current.principal_category_id,
              amount: split.principal,
              source_funding_id: current.debit_funding_id,
              currency: current.currency,
              description: `貸款還本 ${current.name}（年利率 ${rate}%）`,
            }),
          );
          const nextBal = Math.max(
            0,
            currency(current.balance).subtract(split.principal).value,
          );
          deps.patchLoan({
            ...current,
            balance: nextBal,
            status: nextBal <= 0 ? "paid_off" : "open",
            updated_at: Date.now(),
          });
          posted += 1;
        }
      }
    }
  }

  return { posted, skipped, warnings };
}
