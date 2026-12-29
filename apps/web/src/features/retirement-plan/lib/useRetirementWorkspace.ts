import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import {
  useMergedInstruments,
  useMergedLoansCatalog,
  useMergedPositions,
  useMergedRetirementDomain,
} from "@/shared/lib/usePersonalDomainQuery";
import {
  useMergedCapitalEventsForBooks,
  useMergedPortfolioMembersForBooks,
  useMergedPortfolioParticipantsForBooks,
  useMergedSharedPortfolioBooks,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import {
  type DividendYearStatsResponse,
  useYearStatsQuery,
  type YearStatsResponse,
} from "@/shared/lib/useYearStatsQuery";
import {
  computeDividendCoverage,
  emptyDividendYearStats,
} from "@/shared/model/finance/dividendReport";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  createDefaultRetirementPlan,
  isLedgerStatusClosed,
  type RetirementCashflowEvent,
  type RetirementDisplayMode,
  type RetirementExternalAsset,
  type RetirementPlan,
} from "@/shared/model/finance/types";
import { resolveRetirementAssetPool } from "./assetPool";
import {
  computeExpenseBaselineFromYearStats,
  computeRecentLivingExpenseBaseline,
  type ExpenseBaselineSuggestion,
} from "./expenseBaseline";
import { buildLoanCashflowSchedule } from "./loanCashflow";
import { runRetirementProjection } from "./projectionEngine";

const EMPTY_YEAR_STATS: YearStatsResponse = { year: 2026, months: [] };
const identityStatsMap = (data: YearStatsResponse) => data;
const identityDividendStatsMap = (data: DividendYearStatsResponse) => data;

export interface UseRetirementWorkspaceOpts {
  userId: string | null | undefined;
}

/**
 * Coordinates D1 queries, Zustand offline write-buffer, system linked assets,
 * active loan cashflow schedule, recent living expense baseline, and deterministic
 * multi-year projection output for the retirement planning workspace.
 */
export function useRetirementWorkspace({ userId }: UseRetirementWorkspaceOpts) {
  const { t } = useTranslation("retirement");
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const personalEnabled = usePersonalReadsEnabled();
  const sharedEnabled = useSharedReadsEnabled();

  const store = useFinanceStore(
    useShallow((s) => ({
      banks: s.banks || [],
      fundingLocations: s.fundingLocations || [],
      groups: s.groups || [],
      categories: s.categories || [],
      transactions: s.transactions || [],
      instruments: s.instruments || [],
      positions: s.positions || [],
      loans: s.loans || [],
      loanRatePeriods: s.loanRatePeriods || [],
      portfolioBooks: s.portfolioBooks || [],
      portfolioMembers: s.portfolioMembers || [],
      portfolioParticipants: s.portfolioParticipants || [],
      portfolioCapitalEvents: s.portfolioCapitalEvents || [],
      retirementPlans: s.retirementPlans || [],
      retirementExternalAssets: s.retirementExternalAssets || [],
      retirementCashflowEvents: s.retirementCashflowEvents || [],
      rates: s.rates?.rates || { TWD: 1 },
      saveRetirementPlan: s.saveRetirementPlan,
      saveRetirementExternalAsset: s.saveRetirementExternalAsset,
      deleteRetirementExternalAsset: s.deleteRetirementExternalAsset,
      saveRetirementCashflowEvent: s.saveRetirementCashflowEvent,
      deleteRetirementCashflowEvent: s.deleteRetirementCashflowEvent,
    })),
  );

  const { value: banks } = useMergedBanks(store.banks, personalEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    store.fundingLocations,
    personalEnabled,
  );
  const { value: catCatalog } = useMergedCategoryCatalog(
    store.groups,
    store.categories,
    personalEnabled,
  );
  const { value: instruments } = useMergedInstruments(
    store.instruments,
    personalEnabled,
  );
  const { value: positions } = useMergedPositions(
    store.positions,
    personalEnabled,
  );
  const { value: loansCatalog } = useMergedLoansCatalog(
    store.loans,
    store.loanRatePeriods,
    personalEnabled,
  );
  const {
    value: retirementDomain,
    loading: retirementLoading,
    error: retirementError,
  } = useMergedRetirementDomain(
    store.retirementPlans,
    store.retirementExternalAssets,
    store.retirementCashflowEvents,
    personalEnabled,
  );

  const { value: sharedBooks } = useMergedSharedPortfolioBooks(
    store.portfolioBooks,
    sharedEnabled,
  );
  const activeBookIds = useMemo(
    () =>
      sharedBooks
        .filter((b) => b.is_deleted !== 1 && !isLedgerStatusClosed(b.status))
        .map((b) => b.id),
    [sharedBooks],
  );
  const { value: portfolioMembers } = useMergedPortfolioMembersForBooks(
    store.portfolioMembers,
    activeBookIds,
    sharedEnabled && activeBookIds.length > 0,
  );
  const { value: portfolioParticipants } =
    useMergedPortfolioParticipantsForBooks(
      store.portfolioParticipants,
      activeBookIds,
      sharedEnabled && activeBookIds.length > 0,
    );
  const { value: portfolioCapitalEvents } = useMergedCapitalEventsForBooks(
    store.portfolioCapitalEvents,
    activeBookIds,
    sharedEnabled && activeBookIds.length > 0,
  );

  const { value: currentYearStats } = useYearStatsQuery(
    currentYear,
    userId ?? "",
    "synced",
    identityStatsMap,
    t("errors.loadYearExpense"),
    { ...EMPTY_YEAR_STATS, year: currentYear },
  );
  const { value: previousYearStats } = useYearStatsQuery(
    currentYear - 1,
    userId ?? "",
    "synced",
    identityStatsMap,
    t("errors.loadYearExpense"),
    { ...EMPTY_YEAR_STATS, year: currentYear - 1 },
  );
  const emptyDividend = useMemo(
    () => emptyDividendYearStats(currentYear),
    [currentYear],
  );
  const { value: dividendYearStats, loading: dividendLoading } =
    useYearStatsQuery<DividendYearStatsResponse, DividendYearStatsResponse>(
      currentYear,
      userId ?? "",
      "synced",
      identityDividendStatsMap,
      t("errors.loadDividendStats"),
      emptyDividend,
      "dividend-year",
    );

  const activePlan = useMemo(
    () => retirementDomain.retirementPlans.find((p) => p.is_deleted !== 1),
    [retirementDomain.retirementPlans],
  );
  const plan: RetirementPlan = useMemo(
    () => activePlan ?? createDefaultRetirementPlan(0),
    [activePlan],
  );

  const externalAssets = useMemo(
    () =>
      retirementDomain.retirementExternalAssets.filter(
        (a) => a.is_deleted !== 1,
      ),
    [retirementDomain.retirementExternalAssets],
  );

  const events = useMemo(
    () =>
      retirementDomain.retirementCashflowEvents.filter(
        (e) => e.is_deleted !== 1,
      ),
    [retirementDomain.retirementCashflowEvents],
  );

  const assetPool = useMemo(
    () =>
      resolveRetirementAssetPool({
        fundingLocations,
        banks,
        instruments,
        positions,
        portfolioBooks: sharedBooks,
        portfolioMembers,
        portfolioParticipants,
        portfolioCapitalEvents,
        rates: store.rates,
        userId,
        linkedFundingIds: plan.linked_funding_ids,
        linkedInstrumentIds: plan.linked_instrument_ids,
        linkedBookIds: plan.linked_book_ids,
        externalAssets,
      }),
    [
      fundingLocations,
      banks,
      instruments,
      positions,
      sharedBooks,
      portfolioMembers,
      portfolioParticipants,
      portfolioCapitalEvents,
      store.rates,
      userId,
      plan.linked_funding_ids,
      plan.linked_instrument_ids,
      plan.linked_book_ids,
      externalAssets,
    ],
  );

  const loanSchedule = useMemo(
    () =>
      buildLoanCashflowSchedule({
        loans: loansCatalog.loans,
        rates: store.rates,
        birthYear: plan.birth_year,
        currentYear,
        currentMonth,
        maxYear: plan.birth_year + plan.life_expectancy_age,
        translate: (key, values) =>
          values ? String(t(key, values)) : String(t(key)),
      }),
    [
      loansCatalog.loans,
      store.rates,
      plan.birth_year,
      plan.life_expectancy_age,
      currentYear,
      currentMonth,
      t,
    ],
  );

  const projection = useMemo(
    () =>
      runRetirementProjection({
        plan,
        assetPool,
        loanSchedule,
        events,
        currentYear,
      }),
    [plan, assetPool, loanSchedule, events, currentYear],
  );

  const dividendCoverage = useMemo(
    () =>
      computeDividendCoverage({
        stats: dividendYearStats,
        retirementMonthlyExpenseTwd: plan.post_retire_monthly_expense,
        currentYear,
        currentMonth,
      }),
    [
      dividendYearStats,
      plan.post_retire_monthly_expense,
      currentYear,
      currentMonth,
    ],
  );

  const computeSuggestedExpense = useCallback(
    (excludeLoans: boolean): ExpenseBaselineSuggestion => {
      // Server /api/stats/year is the primary source; local write-buffer is
      // only a fallback when the server has no months (offline / empty).
      const fromServer = computeExpenseBaselineFromYearStats({
        months: [...previousYearStats.months, ...currentYearStats.months],
        loans: loansCatalog.loans,
        excludeLoans,
      });
      if (fromServer.monthCount > 0) {
        return fromServer;
      }
      return computeRecentLivingExpenseBaseline({
        transactions: store.transactions,
        groups: catCatalog.groups,
        categories: catCatalog.categories,
        loans: loansCatalog.loans,
        rates: store.rates,
        excludeLoans,
      });
    },
    [
      store.transactions,
      catCatalog.groups,
      catCatalog.categories,
      loansCatalog.loans,
      store.rates,
      currentYearStats.months,
      previousYearStats.months,
    ],
  );

  const updatePlan = useCallback(
    (patch: Partial<Omit<RetirementPlan, "updated_at">>) => {
      // Cold load: do not persist defaults over a server plan that has not
      // arrived yet.
      if (retirementLoading && !activePlan) return;
      store.saveRetirementPlan({
        ...plan,
        ...patch,
        id: plan.id || "default",
        is_deleted: 0,
      });
    },
    [plan, store, retirementLoading, activePlan],
  );

  const setDisplayMode = useCallback(
    (mode: RetirementDisplayMode) => {
      updatePlan({ display_mode: mode });
    },
    [updatePlan],
  );

  const toggleLinkedId = useCallback(
    (
      field: "linked_funding_ids" | "linked_instrument_ids" | "linked_book_ids",
      id: string,
    ) => {
      const prev = plan[field];
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      updatePlan({ [field]: next });
    },
    [plan, updatePlan],
  );

  const saveExternalAsset = useCallback(
    (asset: Omit<RetirementExternalAsset, "updated_at">) => {
      store.saveRetirementExternalAsset(asset);
    },
    [store],
  );

  const deleteExternalAsset = useCallback(
    (id: string) => {
      const seed = externalAssets.find((a) => a.id === id) ?? null;
      store.deleteRetirementExternalAsset(id, seed);
    },
    [externalAssets, store],
  );

  const saveCashflowEvent = useCallback(
    (event: Omit<RetirementCashflowEvent, "updated_at">) => {
      store.saveRetirementCashflowEvent(event);
    },
    [store],
  );

  const deleteCashflowEvent = useCallback(
    (id: string) => {
      const seed = events.find((e) => e.id === id) ?? null;
      store.deleteRetirementCashflowEvent(id, seed);
    },
    [events, store],
  );

  return {
    plan,
    assetPool,
    loanSchedule,
    events,
    projection,
    dividendCoverage,
    dividendLoading,
    loading: retirementLoading,
    error: retirementError,
    computeSuggestedExpense,
    updatePlan,
    setDisplayMode,
    toggleLinkedId,
    saveExternalAsset,
    deleteExternalAsset,
    saveCashflowEvent,
    deleteCashflowEvent,
  };
}
