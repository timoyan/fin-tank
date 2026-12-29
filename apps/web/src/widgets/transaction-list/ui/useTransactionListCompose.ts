import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ActiveCell } from "@/entities/transaction";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  CategoryItem,
  FundingLocation,
  Transaction,
} from "@/shared/model/finance/types";
import {
  defaultFundingIdForCurrency,
  findEditableCashTx,
  lockExchangeRate,
  monthKeyFromDate,
  todayLocalYmd,
} from "./transactionListHelpers";

type TankView = {
  id: string;
  currency?: string;
  is_deleted?: number;
};

type ComposeDeps = {
  categories: CategoryItem[];
  activeCategories: CategoryItem[];
  transactions: Transaction[];
  remoteTxs: Transaction[] | null;
  fundingLocations: FundingLocation[];
  tankViews: TankView[];
  rates: { rates?: Record<string, number> };
  scheduleListReconcile: (txIds: string[]) => void;
};

/** Drawer form state, save／delete／transfer handlers, fin-quick-add. */
export function useTransactionListCompose(deps: ComposeDeps) {
  const { t } = useTranslation("ledger");
  const {
    categories,
    activeCategories,
    transactions,
    remoteTxs,
    fundingLocations,
    tankViews,
    rates,
    scheduleListReconcile,
  } = deps;

  const saveTransaction = useFinanceStore((s) => s.saveTransaction);
  const transferBetweenTanks = useFinanceStore((s) => s.transferBetweenTanks);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [draft, setDraft] = useState<{
    newTxDate: string;
    newTxDesc: string;
    newTxAmount: string;
    newTxTankId: string;
    newTxDestTankId: string;
    newTxCurrency: string;
    isTransferMode: boolean;
    editingTxId: string | null;
    formError: string | null;
  }>(() => ({
    newTxDate: todayLocalYmd(),
    newTxDesc: "",
    newTxAmount: "",
    newTxTankId: "",
    newTxDestTankId: "",
    newTxCurrency: "TWD",
    isTransferMode: false,
    editingTxId: null,
    formError: null,
  }));

  const {
    newTxDate,
    newTxDesc,
    newTxAmount,
    newTxTankId,
    newTxDestTankId,
    newTxCurrency,
    isTransferMode,
    editingTxId,
    formError,
  } = draft;

  const setNewTxDate: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setDraft((p) => ({
      ...p,
      newTxDate: typeof v === "function" ? v(p.newTxDate) : v,
    }));
  const setNewTxDesc: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setDraft((p) => ({
      ...p,
      newTxDesc: typeof v === "function" ? v(p.newTxDesc) : v,
    }));
  const setNewTxAmount: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setDraft((p) => ({
      ...p,
      newTxAmount: typeof v === "function" ? v(p.newTxAmount) : v,
    }));
  const setNewTxTankId: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setDraft((p) => ({
      ...p,
      newTxTankId: typeof v === "function" ? v(p.newTxTankId) : v,
    }));
  const setNewTxDestTankId: React.Dispatch<React.SetStateAction<string>> = (
    v,
  ) =>
    setDraft((p) => ({
      ...p,
      newTxDestTankId: typeof v === "function" ? v(p.newTxDestTankId) : v,
    }));
  const setNewTxCurrency: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setDraft((p) => ({
      ...p,
      newTxCurrency: typeof v === "function" ? v(p.newTxCurrency) : v,
    }));
  const setIsTransferMode: React.Dispatch<React.SetStateAction<boolean>> = (
    v,
  ) =>
    setDraft((p) => ({
      ...p,
      isTransferMode: typeof v === "function" ? v(p.isTransferMode) : v,
    }));
  const setEditingTxId: React.Dispatch<React.SetStateAction<string | null>> = (
    v,
  ) =>
    setDraft((p) => ({
      ...p,
      editingTxId: typeof v === "function" ? v(p.editingTxId) : v,
    }));
  const setFormError: React.Dispatch<React.SetStateAction<string | null>> = (
    v,
  ) =>
    setDraft((p) => ({
      ...p,
      formError: typeof v === "function" ? v(p.formError) : v,
    }));

  const defaultTankIdForCurrency = (currency: string) =>
    defaultFundingIdForCurrency(tankViews, currency);

  // biome-ignore lint/correctness/useExhaustiveDependencies: by design
  const resetForm = useCallback(
    (categoryId?: string, categoryNameStr?: string) => {
      const date = todayLocalYmd();
      const catId = categoryId || activeCategories[0]?.id || "";
      const catName =
        categoryNameStr ||
        activeCategories.find((c) => c.id === catId)?.name ||
        t("compose.noCategorySelected");
      setNewTxDate(date);
      setNewTxDesc("");
      setNewTxAmount("");
      setIsTransferMode(false);
      setNewTxDestTankId("");
      setNewTxCurrency("TWD");
      setEditingTxId(null);
      setFormError(null);
      setNewTxTankId(defaultTankIdForCurrency("TWD"));
      setActiveCell({
        categoryId: catId,
        categoryName: catName,
        month: monthKeyFromDate(date),
      });
    },
    [activeCategories],
  );

  useEffect(() => {
    const handleQuickAdd = (
      e: CustomEvent<{
        date?: string;
        amount?: number;
        description?: string;
        memo?: string;
        categoryId?: string;
        categoryName?: string;
        recommendedTankId?: string;
        tankId?: string;
        currency?: string;
        directAdd?: boolean;
      }>,
    ) => {
      const {
        categoryId,
        categoryName,
        date,
        amount,
        description,
        recommendedTankId,
        tankId,
        currency,
        directAdd,
      } = e.detail;
      const targetTankId = recommendedTankId || tankId;

      if (directAdd && categoryId && targetTankId) {
        const store = useFinanceStore.getState();
        const category = categories.find((c) => c.id === categoryId);
        const isInflow = category?.type === "income";
        const signedAmount = isInflow
          ? Math.abs(amount || 0)
          : -Math.abs(amount || 0);
        const txCurrency = (currency || "TWD").toUpperCase();

        const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        store.saveTransaction({
          id: txId,
          date: date || todayLocalYmd(),
          category_id: categoryId,
          amount: signedAmount,
          source_funding_id: targetTankId,
          dest_funding_id: null,
          description: description || "",
          currency: txCurrency,
          exchange_rate: 1, // Will be computed on sync or can be skipped for TWD
          is_deleted: 0,
          kind: "cash",
          position_id: null,
          quantity: null,
        });
        scheduleListReconcile([txId]);
        return; // Direct add complete!
      }

      resetForm(categoryId, categoryName);
      setDraft((p) => ({
        ...p,
        ...(date ? { newTxDate: date } : {}),
        ...(amount ? { newTxAmount: amount.toString() } : {}),
        ...(description ? { newTxDesc: description } : {}),
        ...(targetTankId ? { newTxTankId: targetTankId } : {}),
      }));
      setDrawerOpen(true);
    };
    window.addEventListener("fin-quick-add", handleQuickAdd as EventListener);
    return () =>
      window.removeEventListener(
        "fin-quick-add",
        handleQuickAdd as EventListener,
      );
  }, [resetForm, scheduleListReconcile, categories]);

  const openNew = () => {
    resetForm();
    setDrawerOpen(true);
  };

  const openEdit = (txId: string) => {
    const tx = findEditableCashTx(txId, transactions, remoteTxs);
    if (!tx) return;
    const isTransfer = tx.dest_funding_id != null;
    const cat = activeCategories.find((c) => c.id === tx.category_id);
    const currency = (tx.currency || "TWD").toUpperCase();
    setEditingTxId(tx.id);
    setIsTransferMode(isTransfer);
    setNewTxDestTankId(tx.dest_funding_id || "");
    setNewTxDate(tx.date);
    setNewTxDesc(tx.description || "");
    setNewTxAmount(String(Math.abs(tx.amount)));
    setNewTxTankId(tx.source_funding_id);
    setNewTxCurrency(currency);
    setFormError(tx.category_id ? null : t("compose.missingCategoryOnEdit"));
    setActiveCell({
      categoryId: tx.category_id || "",
      categoryName: cat?.name || t("compose.noCategorySelected"),
      month: monthKeyFromDate(tx.date),
    });
    setDrawerOpen(true);
  };

  const handleCancelEdit = () => {
    if (!activeCell) return;
    resetForm(activeCell.categoryId, activeCell.categoryName);
  };

  const handleCategoryChange = (categoryId: string) => {
    const cat = activeCategories.find((c) => c.id === categoryId);
    if (!activeCell) return;
    setFormError(null);
    setActiveCell({
      ...activeCell,
      categoryId,
      categoryName: cat?.name || categoryId,
    });
  };

  const handleCurrencyChange = (currency: string) => {
    const code = currency.toUpperCase();
    setNewTxCurrency(code);
    setFormError(null);
    const src = tankViews.find((t) => t.id === newTxTankId);
    if (!src || (src.currency || "TWD").toUpperCase() !== code) {
      setNewTxTankId(defaultTankIdForCurrency(code));
    }
    const dest = tankViews.find((t) => t.id === newTxDestTankId);
    if (dest && (dest.currency || "TWD").toUpperCase() !== code) {
      setNewTxDestTankId("");
    }
  };

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!activeCell?.categoryId && !isTransferMode) {
      setFormError(t("compose.pickCategory"));
      return;
    }
    const numVal = Number.parseFloat(newTxAmount);
    if (Number.isNaN(numVal) || numVal === 0) {
      setFormError(t("compose.invalidAmount"));
      return;
    }

    const currency = (newTxCurrency || "TWD").toUpperCase();
    const tankMatches = (tankId: string) => {
      const tank = tankViews.find((x) => x.id === tankId && x.is_deleted !== 1);
      return Boolean(
        tank && (tank.currency || "TWD").toUpperCase() === currency,
      );
    };

    if (isTransferMode && !editingTxId) {
      if (!newTxTankId || !newTxDestTankId || newTxTankId === newTxDestTankId) {
        setFormError(t("compose.sameTransferTank"));
        return;
      }
      if (!tankMatches(newTxTankId) || !tankMatches(newTxDestTankId)) {
        setFormError(t("compose.transferCurrencyMismatch"));
        return;
      }
      const beforeIds = new Set(
        (useFinanceStore.getState().transactions || []).map((tx) => tx.id),
      );
      transferBetweenTanks(newTxTankId, newTxDestTankId, Math.abs(numVal), {
        date: newTxDate,
        description: newTxDesc || t("compose.defaultTransferDesc"),
        currency,
        fundingSeeds: fundingLocations,
      });
      const createdIds = useFinanceStore
        .getState()
        .transactions.filter((tx) => !beforeIds.has(tx.id))
        .map((tx) => tx.id);
      setDrawerOpen(false);
      setActiveCell(null);
      if (createdIds.length > 0) scheduleListReconcile(createdIds);
      return;
    }

    if (isTransferMode && editingTxId) {
      setFormError(t("compose.editTransferUnsupported"));
      return;
    }

    const categoryId = activeCell?.categoryId;
    if (!categoryId) {
      setFormError(t("compose.pickCategory"));
      return;
    }
    if (!newTxTankId || !tankMatches(newTxTankId)) {
      setFormError(t("compose.tankCurrencyMismatch"));
      return;
    }
    const category = categories.find((c) => c.id === categoryId);
    const isInflow = category?.type === "income";
    const signedAmount = isInflow ? Math.abs(numVal) : -Math.abs(numVal);
    const existing = editingTxId
      ? transactions.find((t) => t.id === editingTxId)
      : undefined;
    const exchange_rate =
      existing &&
      (existing.currency || "TWD").toUpperCase() === currency &&
      existing.exchange_rate
        ? existing.exchange_rate
        : lockExchangeRate(currency, rates.rates || {});

    const txId =
      editingTxId ||
      `tx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    saveTransaction({
      id: txId,
      date: newTxDate,
      category_id: categoryId,
      amount: signedAmount,
      source_funding_id: newTxTankId,
      dest_funding_id: null,
      description: newTxDesc,
      currency,
      exchange_rate,
      is_deleted: 0,
      kind: existing?.kind || "cash",
      position_id: existing?.position_id ?? null,
      quantity: existing?.quantity ?? null,
    });

    setDrawerOpen(false);
    setActiveCell(null);
    setEditingTxId(null);
    setFormError(null);
    scheduleListReconcile([txId]);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setActiveCell(null);
    setIsTransferMode(false);
    setNewTxDestTankId("");
    setEditingTxId(null);
    setFormError(null);
  };

  const handleDelete = (id: string) => {
    const seed =
      transactions.find((t) => t.id === id) ||
      remoteTxs?.find((t) => t.id === id) ||
      null;
    deleteTransaction(id, seed);
    if (editingTxId === id) closeDrawer();
    scheduleListReconcile([id]);
  };

  // 抽屜開啟時同步 month key 與日期（functional update 避免把 activeCell 放進 deps）
  useEffect(() => {
    if (!drawerOpen) return;
    const mk = monthKeyFromDate(newTxDate);
    setActiveCell((prev) => {
      if (!prev || prev.month === mk) return prev;
      return { ...prev, month: mk };
    });
  }, [newTxDate, drawerOpen]);

  return {
    drawerOpen,
    activeCell,
    newTxDate,
    setNewTxDate,
    newTxDesc,
    setNewTxDesc,
    newTxAmount,
    setNewTxAmount,
    newTxTankId,
    setNewTxTankId,
    newTxDestTankId,
    setNewTxDestTankId,
    newTxCurrency,
    isTransferMode,
    setIsTransferMode,
    editingTxId,
    formError,
    openNew,
    openEdit,
    handleSaveTransaction,
    handleCancelEdit,
    handleCategoryChange,
    handleCurrencyChange,
    closeDrawer,
    handleDelete,
  };
}
