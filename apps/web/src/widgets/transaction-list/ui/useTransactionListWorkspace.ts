import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { formatFundingLabel } from "@/entities/bank";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
  useMergedTankTypes,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedBankBillPayments } from "@/shared/lib/usePersonalDomainQuery";
import { getTanksWithBalances } from "@/shared/model/finance/projections";
import { useFinanceStore } from "@/shared/model/finance/store";
import { useTransactionListCompose } from "./useTransactionListCompose";
import { useTransactionListRemote } from "./useTransactionListRemote";

/** 流水工作區：組裝列表讀取與記帳 compose（公開回傳形狀凍結） */
export function useTransactionListWorkspace() {
  const { t, i18n } = useTranslation("ledger");
  const readsReady = usePersonalReadsEnabled();
  const state = useFinanceStore(
    useShallow((s) => ({
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
      storeTankTypes: s.tankTypes || [],
      transactions: s.transactions,
      storeCategories: s.categories,
      storeGroups: s.groups,
      rates: s.rates,
      storeBankBillPayments: s.bankBillPayments || [],
    })),
  );
  const catalogEnabled = readsReady;
  const {
    value: { categories, groups },
  } = useMergedCategoryCatalog(
    state.storeGroups,
    state.storeCategories,
    catalogEnabled,
  );
  const { value: banks } = useMergedBanks(state.storeBanks, catalogEnabled);
  const { value: fundingLocations } = useMergedFundingLocations(
    state.storeFundingLocations,
    catalogEnabled,
  );
  const { value: tankTypes } = useMergedTankTypes(
    state.storeTankTypes,
    catalogEnabled,
  );
  const { value: bankBillPayments } = useMergedBankBillPayments(
    state.storeBankBillPayments,
    catalogEnabled,
  );

  const remote = useTransactionListRemote(state.transactions);

  const tankViews = useMemo(
    () =>
      getTanksWithBalances({
        ...useFinanceStore.getState(),
        fundingLocations,
        transactions: state.transactions,
        rates: state.rates,
        bankBillPayments,
      }),
    [fundingLocations, state.transactions, state.rates, bankBillPayments],
  );

  const activeCategories = useMemo(
    () => (categories || []).filter((c) => c.is_deleted !== 1),
    [categories],
  );

  const activeGroups = useMemo(
    () => (groups || []).filter((g) => g.is_deleted !== 1),
    [groups],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-compute labels on live locale switch
  const tankName = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of fundingLocations) {
      if (loc.is_deleted !== 1) {
        map.set(loc.id, formatFundingLabel(loc, banks));
      }
    }
    return map;
  }, [banks, fundingLocations, i18n.language]);

  /** 科目 id → 名稱；群組 id → 名稱；科目 id → 群組顯示名（缺則「未分類」） */
  const categoryLabels = useMemo(() => {
    const groupNameById = new Map<string, string>();
    for (const g of activeGroups) groupNameById.set(g.id, g.name);

    const nameById = new Map<string, string>();
    const groupLabelByCatId = new Map<string, string>();
    for (const c of activeCategories) {
      nameById.set(c.id, c.name);
      groupLabelByCatId.set(
        c.id,
        groupNameById.get(c.group_id) || t("list.uncategorized"),
      );
    }
    // API list may include categories not yet in local cache
    for (const [id, name] of remote.remoteCategoryNames) {
      if (!nameById.has(id)) nameById.set(id, name);
    }
    return { nameById, groupLabelByCatId, groupNameById };
  }, [activeCategories, activeGroups, remote.remoteCategoryNames, t]);

  const currencyOptions = useMemo(() => {
    const keys = Object.keys(state.rates.rates || {});
    const base = ["TWD", "USD", "JPY", "EUR", "CAD"];
    return Array.from(new Set([...base, ...keys])).map((c) => ({
      value: c,
      label: c,
    }));
  }, [state.rates.rates]);

  const compose = useTransactionListCompose({
    categories,
    activeCategories,
    transactions: state.transactions,
    remoteTxs: remote.remoteTxs,
    fundingLocations,
    tankViews,
    rates: state.rates,
    scheduleListReconcile: remote.scheduleListReconcile,
  });

  return {
    banks,
    fundingLocations,
    tankTypes: tankTypes || [],
    transactions: state.transactions,
    categories,
    groups,
    filterFrom: remote.filterFrom,
    filterTo: remote.filterTo,
    filterCategoryId: remote.filterCategoryId,
    setFilterFrom: remote.setFilterFrom,
    setFilterTo: remote.setFilterTo,
    setFilterCategoryId: remote.setFilterCategoryId,
    clearFilters: remote.clearFilters,
    listedTxs: remote.listedTxs,
    remoteTxs: remote.remoteTxs,
    listedCategoryIds: remote.listedCategoryIds,
    listTotal: remote.listTotal,
    listHasMore: remote.listHasMore,
    listFetchingMore: remote.listFetchingMore,
    fetchMoreListedTxs: remote.fetchMoreListedTxs,
    remoteLoading: remote.remoteLoading,
    remoteError: remote.remoteError,
    hasRemoteList: remote.hasRemoteList,
    categoryLabels,
    tankName,
    tankViews,
    currencyOptions,
    drawerOpen: compose.drawerOpen,
    activeCell: compose.activeCell,
    newTxDate: compose.newTxDate,
    setNewTxDate: compose.setNewTxDate,
    newTxDesc: compose.newTxDesc,
    setNewTxDesc: compose.setNewTxDesc,
    newTxAmount: compose.newTxAmount,
    setNewTxAmount: compose.setNewTxAmount,
    newTxTankId: compose.newTxTankId,
    setNewTxTankId: compose.setNewTxTankId,
    newTxDestTankId: compose.newTxDestTankId,
    setNewTxDestTankId: compose.setNewTxDestTankId,
    newTxCurrency: compose.newTxCurrency,
    isTransferMode: compose.isTransferMode,
    setIsTransferMode: compose.setIsTransferMode,
    editingTxId: compose.editingTxId,
    formError: compose.formError,
    openNew: compose.openNew,
    openEdit: compose.openEdit,
    handleSaveTransaction: compose.handleSaveTransaction,
    handleCancelEdit: compose.handleCancelEdit,
    handleCategoryChange: compose.handleCategoryChange,
    handleCurrencyChange: compose.handleCurrencyChange,
    closeDrawer: compose.closeDrawer,
    handleDelete: compose.handleDelete,
  };
}
