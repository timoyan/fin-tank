import { i18n } from "@/shared/i18n";
import { toTWD } from "@/shared/model/finance/projections";
import type { Loan } from "@/shared/model/finance/types";

export interface IncludedLoanSummary {
  id: string;
  name: string;
  currency: string;
  balanceTwd: number;
  monthlyPaymentTwd: number;
  payoffYear: number;
  payoffMonth: number;
  payoffAge: number;
  endDate: string;
}

export interface SkippedLoanSummary {
  id: string;
  name: string;
  reason: string;
}

export interface LoanCashflowSchedule {
  includedLoans: IncludedLoanSummary[];
  skippedLoans: SkippedLoanSummary[];
  /** Total scheduled loan payments (TWD, nominal) keyed by calendar year. */
  yearlyPaymentsByYear: Record<number, number>;
  /** Distinct payoff calendar years for milestone pins. */
  payoffYears: number[];
}

function parseYearMonth(ymd: string | null | undefined): {
  year: number;
  month: number;
} | null {
  if (!ymd || typeof ymd !== "string") return null;
  const match = /^(\d{4})-(\d{2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return null;
  }
  return { year, month };
}

/**
 * Build deterministic yearly loan payments using the cashflow-release model:
 * active loans pay monthly installments until their payoff year/month, and
 * drop strictly to `0` for every year strictly after payoff (`year > payoffYear`).
 */
export function buildLoanCashflowSchedule(opts: {
  loans: readonly Loan[];
  rates: Record<string, number>;
  birthYear: number;
  currentYear: number;
  currentMonth?: number;
  maxYear: number;
  translate?: (key: string, values?: Record<string, unknown>) => string;
}): LoanCashflowSchedule {
  const {
    loans,
    rates,
    birthYear,
    currentYear,
    currentMonth = 1,
    maxYear,
    translate,
  } = opts;
  const tr = (key: string, values?: Record<string, unknown>) =>
    translate
      ? translate(key, values)
      : i18n.t(key, { ns: "retirement", ...values });
  const startMonth = Math.min(12, Math.max(1, Math.round(currentMonth)));
  const yearlyPaymentsByYear: Record<number, number> = {};
  const includedLoans: IncludedLoanSummary[] = [];
  const skippedLoans: SkippedLoanSummary[] = [];
  const payoffYearSet = new Set<number>();

  for (const loan of loans) {
    if (loan.is_deleted === 1) continue;
    if (loan.status === "paid_off" || loan.balance <= 0) {
      continue;
    }

    const monthlyPaymentTwd = toTWD(
      loan.payment_amount || 0,
      loan.currency || "TWD",
      rates,
    );
    const balanceTwd = toTWD(loan.balance || 0, loan.currency || "TWD", rates);

    if (!(monthlyPaymentTwd > 0)) {
      skippedLoans.push({
        id: loan.id,
        name: loan.name,
        reason: tr("loanSkip.missingPayment"),
      });
      continue;
    }

    let parsedEnd = parseYearMonth(loan.end_date);
    if (!parsedEnd && balanceTwd > 0 && monthlyPaymentTwd > 0) {
      const estMonths = Math.max(1, Math.ceil(balanceTwd / monthlyPaymentTwd));
      const totalMonths = currentYear * 12 + (startMonth - 1) + estMonths - 1;
      parsedEnd = {
        year: Math.floor(totalMonths / 12),
        month: (totalMonths % 12) + 1,
      };
    }

    if (!parsedEnd) {
      skippedLoans.push({
        id: loan.id,
        name: loan.name,
        reason: tr("loanSkip.missingEndDate"),
      });
      continue;
    }

    if (
      parsedEnd.year < currentYear ||
      (parsedEnd.year === currentYear && parsedEnd.month < startMonth)
    ) {
      skippedLoans.push({
        id: loan.id,
        name: loan.name,
        reason: tr("loanSkip.endedBeforeNow", {
          date: loan.end_date,
        }),
      });
      continue;
    }

    const payoffYear = parsedEnd.year;
    const payoffMonth = parsedEnd.month;
    payoffYearSet.add(payoffYear);

    includedLoans.push({
      id: loan.id,
      name: loan.name,
      currency: loan.currency || "TWD",
      balanceTwd,
      monthlyPaymentTwd,
      payoffYear,
      payoffMonth,
      payoffAge: payoffYear - birthYear,
      endDate: loan.end_date,
    });

    const endLoopYear = Math.min(maxYear, payoffYear);
    for (let y = currentYear; y <= endLoopYear; y++) {
      const fromM = y === currentYear ? startMonth : 1;
      const toM = y === payoffYear ? payoffMonth : 12;
      const monthsPaid = Math.max(0, toM - fromM + 1);
      if (monthsPaid > 0) {
        yearlyPaymentsByYear[y] =
          (yearlyPaymentsByYear[y] || 0) + monthsPaid * monthlyPaymentTwd;
      }
    }
  }

  return {
    includedLoans,
    skippedLoans,
    yearlyPaymentsByYear,
    payoffYears: [...payoffYearSet].sort((a, b) => a - b),
  };
}
