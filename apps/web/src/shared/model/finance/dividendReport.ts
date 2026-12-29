import currency from "currency.js";
import type { DividendYearStatsResponse } from "@/shared/lib/useYearStatsQuery";

export type MonthlyDividendBucket = {
  month: string;
  monthDot: string;
  monthIndex: number;
  label: string;
  totalTwd: number;
  cashTwd: number;
  dripTwd: number;
  count: number;
};

export type ExpenseCoverageMetric = {
  monthlyExpenseTwd: number;
  ratioPercent: number;
  barPercent: number;
  activeMonthCount: number | null;
};

export type DividendCoverageSummary = {
  year: number;
  annualTotalTwd: number;
  annualizedMonthlyTwd: number;
  ytdMonthCount: number | null;
  ytdMonthlyTwd: number | null;
  peakMonth: { month: string; monthIndex: number; amountTwd: number } | null;
  actualExpense: ExpenseCoverageMetric | null;
  retirementExpense: ExpenseCoverageMetric | null;
};

export function emptyDividendYearStats(
  year: number,
): DividendYearStatsResponse {
  return {
    year,
    total_twd: 0,
    cash_twd: 0,
    drip_twd: 0,
    payout_count: 0,
    cash_count: 0,
    drip_count: 0,
    month_totals_twd: {},
    totals_by_currency: {},
    annual_totals_by_currency: {},
    instruments: [],
    items: [],
  };
}

export const EMPTY_DIVIDEND_YEAR_STATS: DividendYearStatsResponse =
  emptyDividendYearStats(0);

export function buildMonthlyDividendSeries(
  year: number,
  data: DividendYearStatsResponse,
): MonthlyDividendBucket[] {
  const byMonth = new Map<
    string,
    { cash: currency; drip: currency; count: number }
  >();
  for (const item of data.items ?? []) {
    const cur = byMonth.get(item.month) ?? {
      cash: currency(0),
      drip: currency(0),
      count: 0,
    };
    if (item.is_drip) {
      cur.drip = cur.drip.add(item.amount_twd);
    } else {
      cur.cash = cur.cash.add(item.amount_twd);
    }
    cur.count += 1;
    byMonth.set(item.month, cur);
  }

  const buckets: MonthlyDividendBucket[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    const month = `${year}-${mm}`;
    const monthDot = `${year}.${mm}`;
    const acc = byMonth.get(month);
    const cashTwd = acc ? acc.cash.value : 0;
    const dripTwd = acc ? acc.drip.value : 0;
    const fallbackTotal = data.month_totals_twd?.[month] ?? 0;
    const totalTwd = acc
      ? acc.cash.add(acc.drip).value
      : Number(fallbackTotal) || 0;
    buckets.push({
      month,
      monthDot,
      monthIndex: m,
      label: `${m}月`,
      totalTwd,
      cashTwd,
      dripTwd,
      count: acc?.count ?? 0,
    });
  }
  return buckets;
}

function buildCoverageMetric(
  annualizedMonthlyTwd: number,
  monthlyExpenseTwd: number | null | undefined,
  activeMonthCount: number | null,
): ExpenseCoverageMetric | null {
  if (
    monthlyExpenseTwd == null ||
    !Number.isFinite(monthlyExpenseTwd) ||
    monthlyExpenseTwd <= 0
  ) {
    return null;
  }
  const ratioPercent = (annualizedMonthlyTwd / monthlyExpenseTwd) * 100;
  if (!Number.isFinite(ratioPercent)) return null;
  return {
    monthlyExpenseTwd,
    ratioPercent,
    barPercent: Math.min(100, Math.max(0, ratioPercent)),
    activeMonthCount,
  };
}

export function computeDividendCoverage(opts: {
  stats: DividendYearStatsResponse;
  yearExpenseMonths?: ReadonlyArray<{ expense_twd: number }>;
  retirementMonthlyExpenseTwd?: number | null;
  currentYear: number;
  currentMonth: number;
}): DividendCoverageSummary {
  const {
    stats,
    yearExpenseMonths,
    retirementMonthlyExpenseTwd,
    currentYear,
    currentMonth,
  } = opts;
  const annualTotalTwd = Number(stats.total_twd) || 0;
  const annualizedMonthlyTwd = annualTotalTwd / 12;

  const isCurrentYear = stats.year === currentYear;
  const clampedMonth = Math.min(12, Math.max(1, Math.trunc(currentMonth) || 1));
  const ytdMonthCount = isCurrentYear ? clampedMonth : null;
  const ytdMonthlyTwd =
    ytdMonthCount !== null ? annualTotalTwd / ytdMonthCount : null;

  const series = buildMonthlyDividendSeries(stats.year, stats);
  let peakMonth: DividendCoverageSummary["peakMonth"] = null;
  for (const b of series) {
    if (b.totalTwd > 0 && (!peakMonth || b.totalTwd > peakMonth.amountTwd)) {
      peakMonth = {
        month: b.month,
        monthIndex: b.monthIndex,
        amountTwd: b.totalTwd,
      };
    }
  }

  let actualExpense: ExpenseCoverageMetric | null = null;
  if (yearExpenseMonths && yearExpenseMonths.length > 0) {
    let activeSum = currency(0);
    let activeCount = 0;
    for (const m of yearExpenseMonths) {
      if (Number.isFinite(m.expense_twd) && m.expense_twd > 0) {
        activeSum = activeSum.add(m.expense_twd);
        activeCount += 1;
      }
    }
    if (activeCount > 0) {
      const avgMonthlyExpense = activeSum.divide(activeCount).value;
      actualExpense = buildCoverageMetric(
        annualizedMonthlyTwd,
        avgMonthlyExpense,
        activeCount,
      );
    }
  }

  const retirementExpense = buildCoverageMetric(
    annualizedMonthlyTwd,
    retirementMonthlyExpenseTwd,
    null,
  );

  return {
    year: stats.year,
    annualTotalTwd,
    annualizedMonthlyTwd,
    ytdMonthCount,
    ytdMonthlyTwd,
    peakMonth,
    actualExpense,
    retirementExpense,
  };
}
