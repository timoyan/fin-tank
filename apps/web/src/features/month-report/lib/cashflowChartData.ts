import currency from "currency.js";
import { getActiveLocale } from "@/shared/i18n";
import type {
  DualSavingsBreakdown,
  DualSavingsContext,
  GroupConfig,
  VoluntaryPensionSource,
} from "../report.types";
import { groupMonthTotal } from "./groupMonthTotal";
import {
  INVESTMENT_REPORT_GROUP_NAME,
  monthReportSummary,
} from "./monthReportSummary";

export interface MonthlyCashflowBarData {
  month: string;
  monthLabel: string;
  income: number;
  expense: number;
  netBalance: number;
  savingsRate: number | null;
  broadSavingsRate: number | null;
  liquiditySavingsRate: number | null;
  savingsBreakdown: DualSavingsBreakdown;
  investmentPnl: number;
}

export interface YearlyCashflowSummary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  averageSavingsRate: number | null;
  averageBroadSavingsRate: number | null;
  averageLiquiditySavingsRate: number | null;
  yearlySavingsBreakdown: DualSavingsBreakdown;
  totalInvestmentPnl: number;
  maxBarValue: number;
  monthsData: MonthlyCashflowBarData[];
}

export interface ExpenseGroupBreakdownItem {
  name: string;
  amount: number;
  percentage: number;
}

export interface ExpenseGroupBreakdown {
  totalExpense: number;
  items: ExpenseGroupBreakdownItem[];
}

/** 格式化月份標籤，例如 "2026.01" -> "1月" (zh-TW/ja), "1월" (ko), or "Jan" (en) */
export function formatMonthShortLabel(monthKey: string): string {
  const parts = monthKey.split(".");
  if (parts.length === 2) {
    const m = Number.parseInt(parts[1], 10);
    if (!Number.isNaN(m) && m >= 1 && m <= 12) {
      const locale = getActiveLocale();
      if (locale === "zh-TW" || locale === "ja") return `${m}月`;
      if (locale === "ko") return `${m}월`;
      return new Intl.DateTimeFormat(locale, { month: "short" }).format(
        new Date(2026, m - 1, 1),
      );
    }
  }
  return monthKey;
}

/** 計算 12 個月收支走勢總結與柱狀圖數據（排除「投資」群組於日常收支外，獨立計算 totalInvestmentPnl） */
export function calculateYearlyCashflow(
  months: string[],
  projections: Record<string, Record<string, number>>,
  groupsConfig: GroupConfig[],
  dualSavingsContext?: DualSavingsContext,
): YearlyCashflowSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let totalInvestmentPnl = 0;
  let maxBarValue = 1000;

  let liquiditySavingsSum = 0;
  let cashRetentionSum = 0;
  let investNetSum = 0;
  let mortgagePrincipalSum = 0;
  let voluntaryPensionSum = 0;
  let broadSavingsSum = 0;
  let liquidityIncomeSum = 0;
  let broadIncomeSum = 0;
  let hasTxPension = false;
  let hasFallbackPension = false;

  const monthsData: MonthlyCashflowBarData[] = months.map((m) => {
    const summary = monthReportSummary(
      groupsConfig,
      projections[m] || {},
      dualSavingsContext,
      m,
    );
    totalIncome += summary.totalIncome;
    totalExpense += summary.totalExpense;
    totalInvestmentPnl += summary.investmentPnl;

    const b = summary.savingsBreakdown;
    liquiditySavingsSum = currency(liquiditySavingsSum).add(
      b.liquiditySavingsTwd,
    ).value;
    cashRetentionSum = currency(cashRetentionSum).add(b.cashRetentionTwd).value;
    investNetSum = currency(investNetSum).add(b.investNetTwd).value;
    mortgagePrincipalSum = currency(mortgagePrincipalSum).add(
      b.mortgagePrincipalTwd,
    ).value;
    voluntaryPensionSum = currency(voluntaryPensionSum).add(
      b.voluntaryPensionTwd,
    ).value;
    broadSavingsSum = currency(broadSavingsSum).add(b.broadSavingsTwd).value;
    liquidityIncomeSum = currency(liquidityIncomeSum).add(
      b.liquidityIncomeTwd,
    ).value;
    broadIncomeSum = currency(broadIncomeSum).add(b.broadIncomeTwd).value;

    if (b.voluntaryPensionSource === "transaction") hasTxPension = true;
    else if (b.voluntaryPensionSource === "retirement_plan") {
      hasFallbackPension = true;
    }

    if (summary.totalIncome > maxBarValue) maxBarValue = summary.totalIncome;
    if (summary.totalExpense > maxBarValue) maxBarValue = summary.totalExpense;

    return {
      month: m,
      monthLabel: formatMonthShortLabel(m),
      income: summary.totalIncome,
      expense: summary.totalExpense,
      netBalance: summary.netBalance,
      savingsRate: summary.savingsRate,
      broadSavingsRate: summary.broadSavingsRate,
      liquiditySavingsRate: summary.liquiditySavingsRate,
      savingsBreakdown: summary.savingsBreakdown,
      investmentPnl: summary.investmentPnl,
    };
  });

  const netBalance = totalIncome - totalExpense;
  const averageLiquiditySavingsRate =
    liquidityIncomeSum > 0
      ? (liquiditySavingsSum / liquidityIncomeSum) * 100
      : null;
  const averageBroadSavingsRate =
    broadIncomeSum > 0 ? (broadSavingsSum / broadIncomeSum) * 100 : null;
  const voluntaryPensionSource: VoluntaryPensionSource = hasTxPension
    ? "transaction"
    : hasFallbackPension
      ? "retirement_plan"
      : "none";

  return {
    totalIncome,
    totalExpense,
    netBalance,
    averageSavingsRate: averageLiquiditySavingsRate,
    averageBroadSavingsRate,
    averageLiquiditySavingsRate,
    yearlySavingsBreakdown: {
      liquiditySavingsTwd: liquiditySavingsSum,
      cashRetentionTwd: cashRetentionSum,
      investNetTwd: investNetSum,
      mortgagePrincipalTwd: mortgagePrincipalSum,
      voluntaryPensionTwd: voluntaryPensionSum,
      voluntaryPensionSource,
      broadSavingsTwd: broadSavingsSum,
      liquidityIncomeTwd: liquidityIncomeSum,
      broadIncomeTwd: broadIncomeSum,
    },
    totalInvestmentPnl,
    maxBarValue,
    monthsData,
  };
}

/** 計算指定月份（或全年度）的各群組日常支出結構佔比（排除「投資」群組） */
export function calculateExpenseBreakdown(
  monthData: Record<string, number>,
  groupsConfig: GroupConfig[],
): ExpenseGroupBreakdown {
  let totalExpense = 0;
  const rawItems: { name: string; amount: number }[] = [];

  for (const group of groupsConfig) {
    if (group.groupName === INVESTMENT_REPORT_GROUP_NAME) continue;
    const val = groupMonthTotal(group, monthData);
    // groupMonthTotal 支出為負值（或 0）
    if (val < 0) {
      const positiveAmount = Math.abs(val);
      totalExpense += positiveAmount;
      rawItems.push({
        name: group.groupName,
        amount: positiveAmount,
      });
    }
  }

  // 依支出金額由大至小排序
  rawItems.sort((a, b) => b.amount - a.amount);

  const items: ExpenseGroupBreakdownItem[] = rawItems.map((item) => ({
    name: item.name,
    amount: item.amount,
    percentage:
      totalExpense > 0
        ? Math.round((item.amount / totalExpense) * 1000) / 10
        : 0,
  }));

  return {
    totalExpense,
    items,
  };
}
