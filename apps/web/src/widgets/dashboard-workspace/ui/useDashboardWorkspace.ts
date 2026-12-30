import currency from "currency.js";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { queryKeys } from "@/shared/api/queryKeys";
import { i18n } from "@/shared/i18n";
import { formatMoney } from "@/shared/lib/formatMoney";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useNetWorthQuery } from "@/shared/lib/useNetWorthQuery";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
  useMergedTankTypes,
} from "@/shared/lib/usePersonalCatalogQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import {
  MAX_LEDGER_EXPENSE_BATCH,
  useMergedCapitalEventsForBooks,
  useMergedLedgerExpensesForLedgers,
  useMergedPortfolioMembersForBooks,
  useMergedPortfolioParticipantsForBooks,
  useMergedSharedLedgers,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import {
  useYearStatsQuery,
  type YearStatsResponse,
} from "@/shared/lib/useYearStatsQuery";
import { useApp } from "@/shared/model/appContext";
import type { DashboardInvestTxRow } from "@/shared/model/finance/portfolio";
import { listActiveSharedBooksForDashboard } from "@/shared/model/finance/portfolioBooks";
import {
  getLedgerTotals,
  getTanksWithBalances,
  toTWD,
} from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  isAssetClassification,
  mergeTankTypesWithDefaults,
} from "@/shared/model/finance/tankTypes";
import {
  isLedgerStatusClosed,
  type SystemState,
} from "@/shared/model/finance/types";
import {
  buildActiveBankNameMap,
  formatTankDisplayName,
} from "./dashboardTankSnapshots";
import type { RecentCashDisplay } from "./RecentTxList";

/** GET /api/stats/recent body. */
export type DashboardRecentResponse = {
  cash: Array<{
    id: string;
    date: string;
    amount: number;
    currency: string;
    category_id: string | null;
    category_name: string | null;
    source_funding_id?: string | null;
    funding_name?: string | null;
    description: string | null;
    kind: string;
  }>;
  invest: Array<{
    id: string;
    date: string;
    amount: number;
    currency: string;
    kind: string;
    kind_label: string;
    instrument_label: string | null;
    quantity: number | null;
    source_funding_id?: string | null;
    funding_name?: string | null;
  }>;
};

export function recentFromApi(data: DashboardRecentResponse): {
  recentCashTx: RecentCashDisplay[];
  recentInvestTx: DashboardInvestTxRow[];
} {
  return {
    recentCashTx: (data.cash || []).map((r) => ({
      id: r.id,
      date: r.date,
      amount: r.amount,
      currency: r.currency || "TWD",
      category_id: r.category_id,
      category_name: r.category_name,
      source_funding_id: r.source_funding_id ?? null,
      funding_name: r.funding_name ?? null,
      description: r.description,
      kind: r.kind,
    })),
    recentInvestTx: (data.invest || []).map((r) => ({
      id: r.id,
      date: r.date,
      kindLabel: r.kind_label,
      instrumentLabel: r.instrument_label,
      quantity: r.quantity,
      amount: r.amount,
      currency: (r.currency || "TWD") as DashboardInvestTxRow["currency"],
      source_funding_id: r.source_funding_id ?? null,
      funding_name: r.funding_name ?? null,
    })),
  };
}

/** 共享投資摘要金額：台幣單行；非台幣原幣＋台幣等值（或缺匯率占位） */
export function formatSharedHoldingAmount(
  equity: number,
  equityTwd: number | null,
  currency: string,
): string {
  const ccy = (currency || "TWD").toUpperCase();
  if (ccy === "TWD") return formatMoney(equity, "TWD");
  const original = formatMoney(equity, ccy);
  if (equityTwd === null) {
    return i18n.t("fallback.twdUnavailable", {
      ns: "dashboard",
      original,
      defaultValue: `${original}（台幣暫無）`,
    });
  }
  return i18n.t("fallback.twdEquivalent", {
    ns: "dashboard",
    original,
    twd: formatMoney(equityTwd, "TWD"),
    defaultValue: `${original}（${formatMoney(equityTwd, "TWD")}）`,
  });
}

function todayLocalMonth(): { year: number; yyyymm: string } {
  const n = new Date();
  const year = n.getFullYear();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  return { year, yyyymm: `${year}-${m}` };
}

/** Map API month totals → Dashboard sign convention (expense negative; avoid -0). */
export function kpisFromYearStats(
  data: YearStatsResponse,
  yyyymm: string,
): { monthIncome: number; monthExpense: number } {
  const row = data.months?.find((m) => m.month.slice(0, 7) === yyyymm);
  if (!row) return { monthIncome: 0, monthExpense: 0 };
  const income = Number(row.income_twd);
  const expense = Number(row.expense_twd);
  const incomeTwd = Number.isFinite(income) ? income : 0;
  const expenseAbs = Math.abs(Number.isFinite(expense) ? expense : 0);
  return {
    monthIncome: incomeTwd || 0,
    monthExpense: expenseAbs ? -expenseAbs : 0,
  };
}

export type DashboardActiveLedgerRow = {
  id: string;
  name: string;
  netTWD: number;
  count: number;
};

/** 總覽工作區：store 衍生（淨資產／月收支／近期流水／活躍共享） */
export function useDashboardWorkspace() {
  const { t } = useTranslation("dashboard");
  const { user, syncStatus } = useApp();
  const slice = useFinanceStore(
    useShallow((s) => ({
      fundingLocations: s.fundingLocations || [],
      banks: s.banks || [],
      tankTypes: s.tankTypes || [],
      transactions: s.transactions,
      rates: s.rates,
      storeCategories: s.categories,
      storeGroups: s.groups,
      instruments: s.instruments || [],
      positions: s.positions || [],
      portfolioBooks: s.portfolioBooks || [],
      storePortfolioMembers: s.portfolioMembers || [],
      portfolioParticipants: s.portfolioParticipants || [],
      portfolioCapitalEvents: s.portfolioCapitalEvents || [],
      ledgers: s.ledgers || [],
      ledgerExpenses: s.ledgerExpenses || [],
    })),
  );

  const ratesMap = slice.rates.rates;
  const { year: statsYear, yyyymm: monthKey } = todayLocalMonth();

  const readsReady = usePersonalReadsEnabled();
  const {
    value: { categories, groups },
  } = useMergedCategoryCatalog(
    slice.storeGroups,
    slice.storeCategories,
    readsReady,
  );
  const { value: mergedFundingLocations, loading: fundingLoading } =
    useMergedFundingLocations(slice.fundingLocations, readsReady);
  const tanksLoading = !readsReady || fundingLoading;
  const { value: banks } = useMergedBanks(slice.banks, readsReady);
  const { value: mergedTankTypes } = useMergedTankTypes(
    slice.tankTypes,
    readsReady,
  );
  const tankTypes = useMemo(
    () => mergeTankTypesWithDefaults(mergedTankTypes),
    [mergedTankTypes],
  );

  // 活躍共享 strip: books from shared GET; capital events for the strip's
  // top books from per-book capital-events GET (P4 no longer fills the store).
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const {
    value: sharedLedgers,
    loading: sharedLedgersLoading,
    error: sharedLedgersError,
  } = useMergedSharedLedgers(slice.ledgers, sharedReadsEnabled);
  const {
    value: sharedPortfolioBooks,
    loading: sharedBooksLoading,
    error: sharedBooksError,
  } = useMergedSharedPortfolioBooks(slice.portfolioBooks, sharedReadsEnabled);
  const sharedLoadError = sharedLedgersError ?? sharedBooksError;

  const stripBookIds = useMemo(() => {
    if (!user?.id) return [] as string[];
    return sharedPortfolioBooks
      .filter((b) => b.is_deleted !== 1 && !isLedgerStatusClosed(b.status))
      .sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0))
      .slice(0, 5)
      .map((b) => b.id);
  }, [user?.id, sharedPortfolioBooks]);

  const { value: stripPortfolioMembers, loading: stripMembersLoading } =
    useMergedPortfolioMembersForBooks(
      slice.storePortfolioMembers,
      stripBookIds,
      sharedReadsEnabled,
    );
  const { value: stripPortfolioParticipants } =
    useMergedPortfolioParticipantsForBooks(
      slice.portfolioParticipants,
      stripBookIds,
      sharedReadsEnabled,
    );

  const { value: stripCapitalEvents, error: stripCapitalError } =
    useMergedCapitalEventsForBooks(
      slice.portfolioCapitalEvents,
      stripBookIds,
      sharedReadsEnabled,
    );

  const stripLedgerIds = useMemo(
    () =>
      sharedLedgers
        .filter((t) => t.is_deleted !== 1 && !isLedgerStatusClosed(t.status))
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
        .slice(0, MAX_LEDGER_EXPENSE_BATCH)
        .map((t) => t.id),
    [sharedLedgers],
  );

  const { value: stripLedgerExpenses, error: stripExpensesError } =
    useMergedLedgerExpensesForLedgers(
      slice.ledgerExpenses,
      stripLedgerIds,
      sharedReadsEnabled,
    );
  const sharedStripError =
    sharedLoadError ?? stripCapitalError ?? stripExpensesError;
  const mapMonthKpis = useCallback(
    (data: YearStatsResponse) => kpisFromYearStats(data, monthKey),
    [monthKey],
  );
  const {
    value: monthKpis,
    loading: monthStatsLoading,
    error: monthStatsError,
  } = useYearStatsQuery(
    statsYear,
    slice.transactions,
    syncStatus,
    mapMonthKpis,
    t("errors.monthStats"),
    { monthIncome: 0, monthExpense: 0 },
  );
  const { monthIncome, monthExpense } = monthKpis;

  const {
    value: recentMapped,
    loading: recentStatsLoadingRaw,
    error: recentStatsError,
  } = usePersonalGetQuery(
    queryKeys.personal.stats.recent,
    "stats/recent",
    recentFromApi,
    t("errors.recentStats"),
    { recentCashTx: [], recentInvestTx: [] },
    readsReady,
  );
  const recentStatsLoading = !readsReady || recentStatsLoadingRaw;
  const { recentCashTx, recentInvestTx } = recentMapped;

  const {
    value: netWorthParts,
    loading: netWorthLoading,
    error: netWorthError,
  } = useNetWorthQuery(null, syncStatus);
  const netWorth = netWorthParts.total;

  const tanks = useMemo(
    () =>
      getTanksWithBalances({
        fundingLocations: mergedFundingLocations,
      } as SystemState),
    [mergedFundingLocations],
  );

  const tankNameMap = useMemo(() => {
    const bankMap = buildActiveBankNameMap(banks);
    const map = new Map<string, string>();
    for (const tank of tanks) {
      const bankName = (tank.bank_id && bankMap.get(tank.bank_id)) || null;
      map.set(tank.id, formatTankDisplayName(tank.name, bankName));
    }
    return map;
  }, [tanks, banks]);

  const localTanksTotalTwd = useMemo(
    () =>
      tanks
        .filter((tank) => isAssetClassification(tank, tankTypes))
        .reduce(
          (sum, tank) => sum + toTWD(tank.balance, tank.currency, ratesMap),
          0,
        ),
    [tanks, tankTypes, ratesMap],
  );

  const personalNetWorth = useMemo(() => {
    const apiTanks = Number(netWorthParts?.tanks) || 0;
    const apiPortfolio = Number(netWorthParts?.portfolio) || 0;
    const apiSharedBooks = Number(netWorthParts?.sharedBooks) || 0;
    const useLocalFallback =
      (netWorthError != null || netWorthLoading) &&
      apiTanks === 0 &&
      apiPortfolio === 0 &&
      apiSharedBooks === 0 &&
      localTanksTotalTwd !== 0;
    const tanksTotal = useLocalFallback ? localTanksTotalTwd : apiTanks;
    return {
      tanks: tanksTotal,
      portfolio: apiPortfolio,
      sharedBooks: apiSharedBooks,
      personalTotal: currency(tanksTotal).add(apiPortfolio).add(apiSharedBooks)
        .value,
    };
  }, [netWorthParts, netWorthError, netWorthLoading, localTanksTotalTwd]);

  const activeLedgers = useMemo((): DashboardActiveLedgerRow[] => {
    return stripLedgerIds.map((id) => {
      const ledger = sharedLedgers.find((t) => t.id === id);
      const totals = getLedgerTotals(
        { ledgerExpenses: stripLedgerExpenses },
        id,
      );
      return {
        id,
        name: ledger?.name ?? id,
        netTWD: totals.netTWD,
        count: totals.count,
      };
    });
  }, [stripLedgerIds, sharedLedgers, stripLedgerExpenses]);

  const activeSharedBooks = useMemo(
    () =>
      listActiveSharedBooksForDashboard({
        books: sharedPortfolioBooks,
        members: stripPortfolioMembers,
        participants: stripPortfolioParticipants,
        capitalEvents: stripCapitalEvents,
        userId: user?.id,
        rates: ratesMap,
        membersReady:
          sharedReadsEnabled && stripBookIds.length > 0 && !stripMembersLoading,
      }),
    [
      sharedPortfolioBooks,
      stripPortfolioMembers,
      stripPortfolioParticipants,
      stripCapitalEvents,
      user?.id,
      ratesMap,
      sharedReadsEnabled,
      stripBookIds.length,
      stripMembersLoading,
    ],
  );

  const categoryName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      if (c.is_deleted !== 1) map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const sharedLoading =
    user != null &&
    (sharedReadsEnabled
      ? sharedLedgersLoading || sharedBooksLoading || stripMembersLoading
      : syncStatus === "syncing");

  return {
    readsReady,
    tanksLoading,
    netWorth,
    netWorthParts,
    personalNetWorth,
    netWorthLoading,
    netWorthError,
    monthKey,
    monthIncome,
    monthExpense,
    monthStatsLoading,
    monthStatsError,
    recentCashTx,
    recentInvestTx,
    recentStatsLoading,
    recentStatsError,
    tanks,
    banks,
    tankTypes,
    tankNameMap,
    ratesMap,
    categories,
    groups,
    categoryName,
    activeLedgers,
    activeSharedBooks,
    sharedLoading,
    sharedLoadError: sharedStripError,
  };
}
