import { monthStatsExcludedCategoryIds } from "@/shared/model/finance/categoryStats";
import { isPersonalInvestmentTransaction } from "@/shared/model/finance/portfolio";
import { toTWD } from "@/shared/model/finance/projections";
import type {
  CategoryGroup,
  CategoryItem,
  Loan,
  Transaction,
} from "@/shared/model/finance/types";

export interface ExpenseBaselineSuggestion {
  monthlyAverageTwd: number;
  monthCount: number;
  excludedLoanTotalTwd: number;
}

/**
 * Compute average monthly personal daily living expense (TWD) from recent
 * non-deleted transactions, excluding transfers, investment P&L, and optionally
 * excluding loan principal/interest/fee category outflows to prevent double-counting.
 */
export function computeRecentLivingExpenseBaseline(opts: {
  transactions: readonly Transaction[];
  groups: readonly CategoryGroup[];
  categories: readonly CategoryItem[];
  loans: readonly Loan[];
  rates: Record<string, number>;
  monthsToAverage?: number;
  excludeLoans?: boolean;
}): ExpenseBaselineSuggestion {
  const {
    transactions,
    groups,
    categories,
    loans,
    rates,
    monthsToAverage = 6,
    excludeLoans = true,
  } = opts;

  const excludedCategories = monthStatsExcludedCategoryIds({
    groups: [...groups],
    categories: [...categories],
  });

  const loanCategoryIds = new Set<string>();
  for (const loan of loans) {
    if (loan.is_deleted === 1) continue;
    if (loan.principal_category_id)
      loanCategoryIds.add(loan.principal_category_id);
    if (loan.interest_category_id)
      loanCategoryIds.add(loan.interest_category_id);
    if (loan.fee_category_id) loanCategoryIds.add(loan.fee_category_id);
  }

  const byMonth = new Map<string, number>();
  let excludedLoanTotalTwd = 0;

  for (const tx of transactions) {
    if (tx.is_deleted === 1) continue;
    if (tx.dest_funding_id !== null) continue;
    if (isPersonalInvestmentTransaction(tx)) continue;
    if (excludedCategories.has(tx.category_id)) continue;
    if (!(tx.amount < 0)) continue;

    const absTwd = Math.abs(
      toTWD(tx.amount, tx.currency, rates, tx.exchange_rate),
    );
    if (loanCategoryIds.has(tx.category_id)) {
      excludedLoanTotalTwd += absTwd;
      if (excludeLoans) continue;
    }

    const monthKey = typeof tx.date === "string" ? tx.date.slice(0, 7) : "";
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + absTwd);
  }

  const sortedMonths = [...byMonth.keys()].sort((a, b) => b.localeCompare(a));
  const recentMonths = sortedMonths.slice(0, Math.max(1, monthsToAverage));
  if (recentMonths.length === 0) {
    return {
      monthlyAverageTwd: 0,
      monthCount: 0,
      excludedLoanTotalTwd: Math.round(excludedLoanTotalTwd),
    };
  }

  const total = recentMonths.reduce((sum, m) => sum + (byMonth.get(m) || 0), 0);
  return {
    monthlyAverageTwd: Math.round(total / recentMonths.length),
    monthCount: recentMonths.length,
    excludedLoanTotalTwd: Math.round(excludedLoanTotalTwd),
  };
}

export interface YearStatsMonthEntry {
  month: string;
  expense_twd: number;
  by_category?: Array<{ category_id: string; amount_twd: number }>;
}

/**
 * Fallback helper when personal transactions live on server stats endpoint
 * rather than local Zustand write-buffer: averages recent months from
 * `/api/stats/year`, optionally subtracting loan category outflows.
 */
export function computeExpenseBaselineFromYearStats(opts: {
  months: readonly YearStatsMonthEntry[];
  loans: readonly Loan[];
  monthsToAverage?: number;
  excludeLoans?: boolean;
}): ExpenseBaselineSuggestion {
  const { months, loans, monthsToAverage = 6, excludeLoans = true } = opts;
  const loanCategoryIds = new Set<string>();
  for (const loan of loans) {
    if (loan.is_deleted === 1) continue;
    if (loan.principal_category_id)
      loanCategoryIds.add(loan.principal_category_id);
    if (loan.interest_category_id)
      loanCategoryIds.add(loan.interest_category_id);
    if (loan.fee_category_id) loanCategoryIds.add(loan.fee_category_id);
  }

  let excludedLoanTotalTwd = 0;
  const activeMonths = months
    .map((m) => {
      let loanInMonth = 0;
      for (const cat of m.by_category || []) {
        if (loanCategoryIds.has(cat.category_id) && cat.amount_twd < 0) {
          loanInMonth += Math.abs(cat.amount_twd);
        }
      }
      excludedLoanTotalTwd += loanInMonth;
      const netExpense = excludeLoans
        ? Math.max(0, (m.expense_twd || 0) - loanInMonth)
        : m.expense_twd || 0;
      return { month: m.month, expense: netExpense };
    })
    .filter((m) => m.expense > 0)
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, Math.max(1, monthsToAverage));

  if (activeMonths.length === 0) {
    return {
      monthlyAverageTwd: 0,
      monthCount: 0,
      excludedLoanTotalTwd: Math.round(excludedLoanTotalTwd),
    };
  }

  const total = activeMonths.reduce((sum, m) => sum + m.expense, 0);
  return {
    monthlyAverageTwd: Math.round(total / activeMonths.length),
    monthCount: activeMonths.length,
    excludedLoanTotalTwd: Math.round(excludedLoanTotalTwd),
  };
}
