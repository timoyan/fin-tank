import type {
  DualSavingsBreakdown,
  DualSavingsContext,
  GroupConfig,
} from "../report.types";
import {
  computeDualSavingsMonth,
  INVESTMENT_REPORT_GROUP_NAME,
} from "./dualSavings";
import { groupMonthTotal } from "./groupMonthTotal";

export { INVESTMENT_REPORT_GROUP_NAME };

export type MonthReportSummary = {
  netBalance: number;
  totalIncome: number;
  totalExpense: number;
  savingsRate: number | null;
  broadSavingsRate: number | null;
  liquiditySavingsRate: number | null;
  savingsBreakdown: DualSavingsBreakdown;
  investmentPnl: number;
};

/**
 * 與窄螢幕月度統計卡片同一套結餘／收支／雙儲蓄率。
 * 「投資」群組拆出至 `investmentPnl`，不混入日常總收入／總支出／當月結餘／儲蓄率。
 */
export function monthReportSummary(
  groupsConfig: GroupConfig[],
  monthData: Record<string, number>,
  dualSavingsContext?: DualSavingsContext,
  monthKey?: string,
): MonthReportSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let investmentPnl = 0;
  for (const group of groupsConfig) {
    const val = groupMonthTotal(group, monthData);
    if (group.groupName === INVESTMENT_REPORT_GROUP_NAME) {
      investmentPnl += val;
      continue;
    }
    if (val > 0) {
      totalIncome += val;
    } else {
      totalExpense += Math.abs(val);
    }
  }
  const netBalance = totalIncome - totalExpense;
  const dual = computeDualSavingsMonth({
    groupsConfig,
    monthData,
    totalIncome,
    totalExpense,
    context: dualSavingsContext,
    monthKey,
  });
  return {
    netBalance,
    totalIncome,
    totalExpense,
    savingsRate: dual.liquiditySavingsRate,
    broadSavingsRate: dual.broadSavingsRate,
    liquiditySavingsRate: dual.liquiditySavingsRate,
    savingsBreakdown: dual.breakdown,
    investmentPnl,
  };
}
