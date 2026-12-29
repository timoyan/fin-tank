import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
} from "@/shared/lib/usePersonalCatalogQuery";
import {
  useMergedBankBillPayments,
  useMergedLoansCatalog,
  useMergedRetirementDomain,
} from "@/shared/lib/usePersonalDomainQuery";
import {
  type DividendYearStatsResponse,
  type InvestYearStatsResponse,
  useYearStatsQuery,
  type YearStatsResponse,
} from "@/shared/lib/useYearStatsQuery";
import { useApp } from "@/shared/model/appContext";
import { emptyDividendYearStats } from "@/shared/model/finance/dividendReport";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  Bank,
  BankBillPayment,
  Loan,
  LoanRatePeriod,
  RetirementCashflowEvent,
  RetirementExternalAsset,
  RetirementPlan,
} from "@/shared/model/finance/types";
import { buildDynamicGroupsConfig } from "../lib/buildDynamicGroupsConfig";
import { buildDualSavingsContext } from "../lib/dualSavings";
import { expandableGroupNames } from "../lib/groupMonthTotal";
import type { PersonalInvestMonthRow } from "../lib/personalInvestMonthStats";
import { buildMonthsForYear, resolveDefaultReportYear } from "../report.types";

export type { InvestYearStatsResponse, YearStatsResponse };

const EMPTY_BANKS: Bank[] = [];
const EMPTY_BANK_BILL_PAYMENTS: BankBillPayment[] = [];
const EMPTY_LOANS: Loan[] = [];
const EMPTY_LOAN_RATE_PERIODS: LoanRatePeriod[] = [];
const EMPTY_RETIREMENT_PLANS: RetirementPlan[] = [];
const EMPTY_RETIREMENT_EXTERNAL_ASSETS: RetirementExternalAsset[] = [];
const EMPTY_RETIREMENT_CASHFLOW_EVENTS: RetirementCashflowEvent[] = [];

function monthKeyDot(ymdMonth: string): string {
  return ymdMonth.slice(0, 7).replace("-", ".");
}

function mapMonthRecord(
  src: Record<string, number> | undefined,
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!src) return out;
  for (const [k, v] of Object.entries(src)) {
    out[monthKeyDot(k)] = v;
  }
  return out;
}

/** Map API year months (`YYYY-MM`) → ledger projection keys (`YYYY.MM`).
 * Duplicate `category_id` in one month: last row wins (API normally sends one per id). */
export function projectionsFromYearStats(
  data: YearStatsResponse,
): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const m of data.months) {
    const key = monthKeyDot(m.month);
    const cell: Record<string, number> = {};
    for (const row of m.by_category ?? []) {
      if (row.category_id) cell[row.category_id] = row.amount_twd;
    }
    out[key] = cell;
  }
  return out;
}

type YearStatsWithExpenses = {
  projections: Record<string, Record<string, number>>;
  yearExpenseMonths: Array<{ expense_twd: number }>;
};

const EMPTY_YEAR_STATS_WITH_EXPENSES: YearStatsWithExpenses = {
  projections: {},
  yearExpenseMonths: [],
};

function mapYearStatsWithExpenses(
  data: YearStatsResponse,
): YearStatsWithExpenses {
  return {
    projections: projectionsFromYearStats(data),
    yearExpenseMonths: (data.months || []).map((m) => ({
      expense_twd: Number(m.expense_twd) || 0,
    })),
  };
}

const identityDividendStatsMap = (data: DividendYearStatsResponse) => data;

export type InvestYearMapped = {
  investRows: PersonalInvestMonthRow[];
  investmentTotalsByCurrency: Record<string, Record<string, number>>;
  investmentSellTotalsByCurrency: Record<string, Record<string, number>>;
  investmentNetTotalsByCurrency: Record<string, Record<string, number>>;
};

/** Map invest-year API → UI month keys (`YYYY.MM`). */
export function investStatsFromApi(
  data: InvestYearStatsResponse,
): InvestYearMapped {
  const investRows: PersonalInvestMonthRow[] = (data.instruments || []).map(
    (row) => {
      const monthSpend = mapMonthRecord(
        row.month_buy_twd ?? row.month_spend_twd,
      );
      const monthSell = mapMonthRecord(row.month_sell_twd);
      const monthNetRaw = mapMonthRecord(row.month_net_twd);
      const allMonths = new Set([
        ...Object.keys(monthSpend),
        ...Object.keys(monthSell),
        ...Object.keys(monthNetRaw),
      ]);
      const monthNet: Record<string, number> = {};
      for (const m of allMonths) {
        monthNet[m] =
          m in monthNetRaw
            ? monthNetRaw[m]
            : (monthSpend[m] || 0) - (monthSell[m] || 0);
      }
      return {
        instrumentId: row.instrument_id,
        label: row.label,
        monthSpend,
        monthSell,
        monthNet,
      };
    },
  );
  const investmentTotalsByCurrency: Record<string, Record<string, number>> = {};
  for (const [currency, months] of Object.entries(
    data.totals_by_currency || {},
  )) {
    investmentTotalsByCurrency[currency] = mapMonthRecord(months);
  }
  const investmentSellTotalsByCurrency: Record<
    string,
    Record<string, number>
  > = {};
  for (const [currency, months] of Object.entries(
    data.sell_totals_by_currency || {},
  )) {
    investmentSellTotalsByCurrency[currency] = mapMonthRecord(months);
  }
  const investmentNetTotalsByCurrency: Record<
    string,
    Record<string, number>
  > = {};
  const allCurrencies = new Set([
    ...Object.keys(investmentTotalsByCurrency),
    ...Object.keys(investmentSellTotalsByCurrency),
    ...Object.keys(data.net_totals_by_currency || {}),
  ]);
  for (const currency of allCurrencies) {
    const rawNet = mapMonthRecord(data.net_totals_by_currency?.[currency]);
    const buys = investmentTotalsByCurrency[currency] || {};
    const sells = investmentSellTotalsByCurrency[currency] || {};
    const monthsSet = new Set([
      ...Object.keys(buys),
      ...Object.keys(sells),
      ...Object.keys(rawNet),
    ]);
    const netMap: Record<string, number> = {};
    for (const m of monthsSet) {
      netMap[m] = m in rawNet ? rawNet[m] : (buys[m] || 0) - (sells[m] || 0);
    }
    investmentNetTotalsByCurrency[currency] = netMap;
  }
  return {
    investRows,
    investmentTotalsByCurrency,
    investmentSellTotalsByCurrency,
    investmentNetTotalsByCurrency,
  };
}

export function useMonthReportWorkspace() {
  const { t, i18n } = useTranslation("report");
  const { syncStatus } = useApp();
  const state = useFinanceStore(
    useShallow((s) => ({
      transactions: s.transactions,
      storeCategories: s.categories,
      storeGroups: s.groups,
      rates: s.rates,
      instruments: s.instruments,
      positions: s.positions,
      storeBanks: s.banks ?? EMPTY_BANKS,
      storeBankBillPayments: s.bankBillPayments ?? EMPTY_BANK_BILL_PAYMENTS,
      storeLoans: s.loans ?? EMPTY_LOANS,
      storeLoanRatePeriods: s.loanRatePeriods ?? EMPTY_LOAN_RATE_PERIODS,
      storeRetirementPlans: s.retirementPlans ?? EMPTY_RETIREMENT_PLANS,
      storeRetirementExternalAssets:
        s.retirementExternalAssets ?? EMPTY_RETIREMENT_EXTERNAL_ASSETS,
      storeRetirementCashflowEvents:
        s.retirementCashflowEvents ?? EMPTY_RETIREMENT_CASHFLOW_EVENTS,
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: { categories, groups },
  } = useMergedCategoryCatalog(
    state.storeGroups,
    state.storeCategories,
    catalogEnabled,
  );
  const { value: banks } = useMergedBanks(state.storeBanks, catalogEnabled);
  const { value: bankBillPayments } = useMergedBankBillPayments(
    state.storeBankBillPayments,
    catalogEnabled,
  );
  const {
    value: { loans },
  } = useMergedLoansCatalog(
    state.storeLoans,
    state.storeLoanRatePeriods,
    catalogEnabled,
  );
  const {
    value: { retirementPlans },
  } = useMergedRetirementDomain(
    state.storeRetirementPlans,
    state.storeRetirementExternalAssets,
    state.storeRetirementCashflowEvents,
    catalogEnabled,
  );

  /** Invest-year labels join instruments/positions — refetch after those sync too. */
  const investSourceIdentity = useMemo(
    () => [state.transactions, state.instruments, state.positions] as const,
    [state.transactions, state.instruments, state.positions],
  );

  const [reportYearOverride, setReportYearOverride] = useState<number | null>(
    null,
  );
  const reportYear =
    reportYearOverride ?? resolveDefaultReportYear(state.transactions || []);
  const months = useMemo(() => buildMonthsForYear(reportYear), [reportYear]);

  const [expandedGroupKeys, setExpandedGroupKeys] = useState(
    () => new Set<string>(),
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when year changes
  useEffect(() => {
    setExpandedGroupKeys(new Set());
  }, [reportYear]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-compute dynamic group labels on live locale switch
  const dynamicGroupsConfig = useMemo(
    () => buildDynamicGroupsConfig(categories, groups),
    [categories, groups, i18n.language],
  );

  const expandableNames = useMemo(
    () => expandableGroupNames(dynamicGroupsConfig),
    [dynamicGroupsConfig],
  );

  const allExpandableOpen =
    expandableNames.length > 0 &&
    expandableNames.every((n) => expandedGroupKeys.has(n));

  const expandCollapseLabel = allExpandableOpen
    ? t("workspace.collapseAll")
    : t("workspace.expandAll");
  const expandCollapseDisabled = expandableNames.length === 0;

  const toggleGroup = useCallback((groupName: string) => {
    setExpandedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupName)) next.delete(groupName);
      else next.add(groupName);
      return next;
    });
  }, []);

  const onExpandCollapseAll = useCallback(() => {
    setExpandedGroupKeys((prev) => {
      const everyOpen =
        expandableNames.length > 0 && expandableNames.every((n) => prev.has(n));
      return everyOpen ? new Set() : new Set(expandableNames);
    });
  }, [expandableNames]);

  const {
    value: { projections, yearExpenseMonths },
    loading: statsLoading,
    error: statsError,
  } = useYearStatsQuery(
    reportYear,
    state.transactions,
    syncStatus,
    mapYearStatsWithExpenses,
    t("workspace.errMonthStats"),
    EMPTY_YEAR_STATS_WITH_EXPENSES,
  );

  const emptyDividend = useMemo(
    () => emptyDividendYearStats(reportYear),
    [reportYear],
  );
  const {
    value: dividendYearStats,
    loading: dividendStatsLoading,
    error: dividendStatsError,
  } = useYearStatsQuery<DividendYearStatsResponse, DividendYearStatsResponse>(
    reportYear,
    investSourceIdentity,
    syncStatus,
    identityDividendStatsMap,
    t("workspace.errDividendStats"),
    emptyDividend,
    "dividend-year",
  );

  const retirementMonthlyExpenseTwd = useMemo(() => {
    const activePlan = (retirementPlans || []).find((p) => p.is_deleted !== 1);
    return activePlan ? activePlan.post_retire_monthly_expense : null;
  }, [retirementPlans]);

  const {
    value: investMapped,
    loading: investStatsLoading,
    error: investStatsError,
  } = useYearStatsQuery(
    reportYear,
    investSourceIdentity,
    syncStatus,
    investStatsFromApi,
    t("workspace.errInvestStats"),
    {
      investRows: [],
      investmentTotalsByCurrency: {},
      investmentSellTotalsByCurrency: {},
      investmentNetTotalsByCurrency: {},
    },
    "invest-year",
  );
  const {
    investRows,
    investmentTotalsByCurrency,
    investmentSellTotalsByCurrency,
    investmentNetTotalsByCurrency,
  } = investMapped;

  const exportCSV = useCallback(() => {
    const csvRows: string[] = [];
    csvRows.push(`,,${months.join(",")}`);

    for (const group of dynamicGroupsConfig) {
      csvRows.push(`${group.groupName},,,,,,,,,,,,`);
      for (const subGroup of group.subGroups) {
        const rowCells: string[] = [subGroup.name, ""];
        for (const month of months) {
          const monthData = projections[month] || {};
          let val = 0;
          if (subGroup.isSummary && subGroup.formula) {
            val = subGroup.formula(monthData);
          } else {
            val = monthData[subGroup.id] || 0;
          }
          const targetCategory = categories.find((c) => c.id === subGroup.id);
          const isInflow = targetCategory
            ? targetCategory.type === "income"
            : false;
          const displayVal =
            !subGroup.isSummary && !isInflow ? Math.abs(val) : val;
          rowCells.push(displayVal === 0 ? "-" : displayVal.toFixed(2));
        }
        csvRows.push(rowCells.join(","));
      }
    }

    const csvContent = `\uFEFF${csvRows.join("\n")}`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `BudgetPlan_Export_${reportYear}_${Date.now()}.csv`,
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [months, dynamicGroupsConfig, projections, categories, reportYear]);

  const dualSavingsContext = useMemo(
    () =>
      buildDualSavingsContext({
        loans,
        categories,
        retirementPlans,
        investRows,
      }),
    [loans, categories, retirementPlans, investRows],
  );

  return {
    reportYear,
    setReportYearOverride,
    months,
    dynamicGroupsConfig,
    expandedGroupKeys,
    toggleGroup,
    onExpandCollapseAll,
    expandableNames,
    expandCollapseLabel,
    expandCollapseDisabled,
    projections,
    statsLoading,
    statsError,
    investRows,
    investmentTotalsByCurrency,
    investmentSellTotalsByCurrency,
    investmentNetTotalsByCurrency,
    investStatsLoading,
    investStatsError,
    dividendYearStats,
    dividendStatsLoading,
    dividendStatsError,
    yearExpenseMonths,
    retirementMonthlyExpenseTwd,
    exportCSV,
    categories,
    banks,
    bankBillPayments,
    dualSavingsContext,
    transactions: state.transactions,
    groups,
    rates: state.rates,
  };
}

export type MonthReportWorkspace = ReturnType<typeof useMonthReportWorkspace>;
