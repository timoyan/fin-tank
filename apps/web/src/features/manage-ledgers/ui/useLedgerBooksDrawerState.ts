import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  canEditLedger,
  canManageLedger,
  getLedgerSettlement,
  getLedgerTotals,
  isLedgerStatusClosed,
  ledgerMembersFor,
  ledgerParticipantsFor,
  memberLabel,
} from "@/entities/ledger";
import { useSharePageLedgerReadsEnabled } from "@/shared/lib/shareLedgerReadsGate";
import { useMergedLedgerCategoryTemplates } from "@/shared/lib/usePersonalCatalogQuery";
import {
  useMergedLedgerCategories,
  useMergedLedgerExpenses,
  useMergedLedgerMembers,
  useMergedLedgerParticipants,
  useMergedSharedLedgers,
  useSharedReadsEnabled,
} from "@/shared/lib/useSharedReadQuery";
import { useApp, useCatalogSessionEnabled } from "@/shared/model/appContext";
import { useFinanceStore } from "@/shared/model/finance/store";
import { resolveActiveDetailTab } from "./LedgerBooksDetailTabs";
import { todayLocalYmd } from "./ledgerBooksDrawerStyles";

function maxYmd(a: string, b: string): string {
  if (a >= b) return a;
  return b;
}

export interface UseLedgerBooksDrawerStateParams {
  isOpen: boolean;
  initialLedgerId?: string | null;
  startCreating?: boolean;
  onLedgerSelected?: (ledgerId: string | null) => void;
}

export function useLedgerBooksDrawerState({
  isOpen,
  initialLedgerId = null,
  startCreating = false,
  onLedgerSelected,
}: UseLedgerBooksDrawerStateParams) {
  const { t } = useTranslation("share");
  const { user, triggerSync, isMobile } = useApp();
  const catalogEnabled = useCatalogSessionEnabled();
  const state = useFinanceStore(
    useShallow((s) => ({
      ledgers: s.ledgers || [],
      ledgerExpenses: s.ledgerExpenses || [],
      ledgerCategories: s.ledgerCategories || [],
      ledgerCategoryTemplates: s.ledgerCategoryTemplates || [],
      ledgerMembers: s.ledgerMembers || [],
      ledgerParticipants: s.ledgerParticipants || [],
    })),
  );
  const { value: mergedTemplates } = useMergedLedgerCategoryTemplates(
    state.ledgerCategoryTemplates,
    catalogEnabled,
  );
  const saveLedger = useFinanceStore((s) => s.saveLedger);
  const deleteLedgerExpense = useFinanceStore((s) => s.deleteLedgerExpense);
  const closeLedger = useFinanceStore((s) => s.closeLedger);
  const reopenLedger = useFinanceStore((s) => s.reopenLedger);
  const saveLedgerCategory = useFinanceStore((s) => s.saveLedgerCategory);
  const deleteLedgerCategory = useFinanceStore((s) => s.deleteLedgerCategory);
  const saveLedgerCategoryTemplate = useFinanceStore(
    (s) => s.saveLedgerCategoryTemplate,
  );

  const [selectedLedgerId, setSelectedLedgerId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [createForm, setCreateForm] = useState<{
    isCreating: boolean;
    name: string;
    startDate: string;
    endDate: string;
    note: string;
    createDateError: string | null;
    createError: string | null;
    categoryTemplateId: string;
  }>(() => ({
    isCreating: false,
    name: "",
    startDate: todayLocalYmd(),
    endDate: "",
    note: "",
    createDateError: null,
    createError: null,
    categoryTemplateId: "",
  }));
  const [catForm, setCatForm] = useState<{
    newCatName: string;
    editingCatId: string | null;
    editingCatName: string;
    catMsg: string | null;
  }>({
    newCatName: "",
    editingCatId: null,
    editingCatName: "",
    catMsg: null,
  });
  const [detailTab, setDetailTab] = useState<
    "expense" | "members" | "categories"
  >("expense");
  const [manageTab, setManageTab] = useState<"members" | "categories">(
    "members",
  );

  const {
    isCreating,
    name,
    startDate,
    endDate,
    note,
    createDateError,
    createError,
    categoryTemplateId,
  } = createForm;
  const { newCatName, editingCatId, editingCatName, catMsg } = catForm;

  const setIsCreating: React.Dispatch<React.SetStateAction<boolean>> = (v) =>
    setCreateForm((p) => ({
      ...p,
      isCreating: typeof v === "function" ? v(p.isCreating) : v,
    }));
  const setName: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCreateForm((p) => ({
      ...p,
      name: typeof v === "function" ? v(p.name) : v,
    }));
  const setStartDate: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCreateForm((p) => ({
      ...p,
      startDate: typeof v === "function" ? v(p.startDate) : v,
    }));
  const setEndDate: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCreateForm((p) => ({
      ...p,
      endDate: typeof v === "function" ? v(p.endDate) : v,
    }));
  const setNote: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCreateForm((p) => ({
      ...p,
      note: typeof v === "function" ? v(p.note) : v,
    }));
  const setCreateDateError: React.Dispatch<
    React.SetStateAction<string | null>
  > = (v) =>
    setCreateForm((p) => ({
      ...p,
      createDateError: typeof v === "function" ? v(p.createDateError) : v,
    }));
  const setCreateError: React.Dispatch<React.SetStateAction<string | null>> = (
    v,
  ) =>
    setCreateForm((p) => ({
      ...p,
      createError: typeof v === "function" ? v(p.createError) : v,
    }));
  const setCategoryTemplateId: React.Dispatch<React.SetStateAction<string>> = (
    v,
  ) =>
    setCreateForm((p) => ({
      ...p,
      categoryTemplateId: typeof v === "function" ? v(p.categoryTemplateId) : v,
    }));

  const setNewCatName: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCatForm((p) => ({
      ...p,
      newCatName: typeof v === "function" ? v(p.newCatName) : v,
    }));
  const setEditingCatId: React.Dispatch<React.SetStateAction<string | null>> = (
    v,
  ) =>
    setCatForm((p) => ({
      ...p,
      editingCatId: typeof v === "function" ? v(p.editingCatId) : v,
    }));
  const setEditingCatName: React.Dispatch<React.SetStateAction<string>> = (v) =>
    setCatForm((p) => ({
      ...p,
      editingCatName: typeof v === "function" ? v(p.editingCatName) : v,
    }));
  const setCatMsg: React.Dispatch<React.SetStateAction<string | null>> = (v) =>
    setCatForm((p) => ({
      ...p,
      catMsg: typeof v === "function" ? v(p.catMsg) : v,
    }));

  useEffect(() => {
    if (!isOpen) {
      setSelectedLedgerId(null);
      setEditingExpenseId(null);
      setAddExpenseOpen(false);
      setManageOpen(false);
      setStatsOpen(false);
      setCreateForm((p) => ({ ...p, isCreating: false }));
      setDetailTab("expense");
      setManageTab("members");
      return;
    }
    if (startCreating) {
      setSelectedLedgerId(null);
      setEditingExpenseId(null);
      setAddExpenseOpen(false);
      setManageOpen(false);
      setStatsOpen(false);
      setCreateForm((p) => ({
        ...p,
        isCreating: true,
        name: "",
        startDate: todayLocalYmd(),
        endDate: "",
        note: "",
        createDateError: null,
      }));
      setDetailTab("expense");
      setManageTab("members");
      return;
    }
    if (initialLedgerId) {
      setSelectedLedgerId(initialLedgerId);
      setEditingExpenseId(null);
      setAddExpenseOpen(false);
      setManageOpen(false);
      setStatsOpen(false);
      setCreateForm((p) => ({ ...p, isCreating: false }));
      setDetailTab("expense");
      setManageTab("members");
    } else {
      setSelectedLedgerId(null);
      setEditingExpenseId(null);
      setAddExpenseOpen(false);
      setManageOpen(false);
      setStatsOpen(false);
      setCreateForm((p) => ({ ...p, isCreating: false }));
      setDetailTab("expense");
      setManageTab("members");
    }
  }, [isOpen, initialLedgerId, startCreating]);

  useEffect(() => {
    if (
      !addExpenseOpen &&
      !manageOpen &&
      !statsOpen &&
      !(isMobile && editingExpenseId)
    ) {
      return;
    }
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [addExpenseOpen, manageOpen, statsOpen, isMobile, editingExpenseId]);

  const selectLedger = (id: string | null) => {
    setSelectedLedgerId(id);
    setEditingExpenseId(null);
    setAddExpenseOpen(false);
    setManageOpen(false);
    setStatsOpen(false);
    setDetailTab("expense");
    setManageTab("members");
    if (id) setIsCreating(false);
    onLedgerSelected?.(id);
  };

  // Shared reads are the base truth for the ledger list, selected expenses／
  // categories, and members／participants; store arrays stay the optimistic overlay.
  const sharedReadsEnabled = useSharedReadsEnabled(user != null);
  const shareLedgerReadsEnabled = useSharePageLedgerReadsEnabled(user != null);
  const { value: sharedLedgers, error: ledgersLoadError } =
    useMergedSharedLedgers(state.ledgers, sharedReadsEnabled);
  const {
    value: selectedLedgerExpenses,
    error: expensesLoadError,
    hasNextPage: hasMoreExpenses,
    fetchNextPage: fetchMoreExpenses,
  } = useMergedLedgerExpenses(
    state.ledgerExpenses,
    selectedLedgerId,
    shareLedgerReadsEnabled,
  );
  const { value: selectedLedgerCategories, error: categoriesLoadError } =
    useMergedLedgerCategories(
      state.ledgerCategories,
      selectedLedgerId,
      shareLedgerReadsEnabled,
    );
  const { value: ledgerMembers } = useMergedLedgerMembers(
    state.ledgerMembers,
    selectedLedgerId,
    shareLedgerReadsEnabled,
  );
  const { value: ledgerParticipants } = useMergedLedgerParticipants(
    state.ledgerParticipants,
    selectedLedgerId,
    shareLedgerReadsEnabled,
  );
  const sharedLoadError =
    ledgersLoadError ?? expensesLoadError ?? categoriesLoadError;

  // The drawer shows the whole expense history, so walk the keyset to the end.
  useEffect(() => {
    if (hasMoreExpenses) fetchMoreExpenses();
  }, [hasMoreExpenses, fetchMoreExpenses]);

  const activeLedgers = useMemo(
    () =>
      sharedLedgers
        .filter((t) => t.is_deleted !== 1 && !isLedgerStatusClosed(t.status))
        .sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [sharedLedgers],
  );

  const selectedLedger =
    activeLedgers.find((t) => t.id === selectedLedgerId) ||
    sharedLedgers.find(
      (t) =>
        t.id === selectedLedgerId &&
        t.is_deleted !== 1 &&
        isLedgerStatusClosed(t.status),
    );

  const ledgerTotals = useMemo(() => {
    if (!selectedLedgerId) return null;
    return getLedgerTotals(
      { ledgerExpenses: selectedLedgerExpenses },
      selectedLedgerId,
    );
  }, [selectedLedgerId, selectedLedgerExpenses]);

  const ledgerSettlement = useMemo(() => {
    if (!selectedLedgerId) return [];
    return getLedgerSettlement(
      { ledgerExpenses: selectedLedgerExpenses },
      selectedLedgerId,
    );
  }, [selectedLedgerId, selectedLedgerExpenses]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    if (!selectedLedgerId) return map;
    for (const m of ledgerMembersFor(ledgerMembers, selectedLedgerId)) {
      map.set(m.user_id, memberLabel(m));
    }
    for (const p of ledgerParticipantsFor(
      ledgerParticipants,
      selectedLedgerId,
      { includeDeleted: true },
    )) {
      if (!map.has(p.id)) {
        map.set(p.id, (p.display_name || "").trim() || p.id.slice(0, 10));
      }
    }
    return map;
  }, [selectedLedgerId, ledgerMembers, ledgerParticipants]);

  const catName = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of selectedLedgerCategories) {
      if (c.is_deleted !== 1) map.set(c.id, c.name);
    }
    return map;
  }, [selectedLedgerCategories]);

  const ledgerExps = useMemo(() => {
    if (!selectedLedgerId) return [];
    return selectedLedgerExpenses
      .filter((e) => e.ledger_id === selectedLedgerId && e.is_deleted !== 1)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedLedgerExpenses, selectedLedgerId]);

  const selectedLedgerCats = useMemo(() => {
    if (!selectedLedgerId) return [];
    return selectedLedgerCategories
      .filter((c) => c.ledger_id === selectedLedgerId && c.is_deleted !== 1)
      .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
  }, [selectedLedgerCategories, selectedLedgerId]);

  const resetCreateForm = () => {
    setName("");
    setStartDate(todayLocalYmd());
    setEndDate("");
    setNote("");
    setCreateDateError(null);
    setCreateError(null);
    setCategoryTemplateId("");
  };

  const templateOptions = useMemo(
    () =>
      mergedTemplates
        .filter((t) => t.is_deleted !== 1)
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"))
        .map((t) => ({ value: t.id, label: t.name })),
    [mergedTemplates],
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (endDate && endDate < startDate) {
      setCreateDateError(t("createForm.endBeforeStart"));
      return;
    }
    setCreateDateError(null);
    setCreateError(null);
    const id = `ledger-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tplId = categoryTemplateId.trim() || null;
    const tplNames = tplId
      ? mergedTemplates.find((t) => t.id === tplId && t.is_deleted !== 1)?.names
      : undefined;
    const err = saveLedger(
      {
        id,
        name: name.trim(),
        start_date: startDate,
        end_date: endDate || null,
        note: note.trim() || null,
        status: "open",
        owner_user_id: user?.id || null,
        sharing_paused: 0,
        sharing_paused_at: null,
        is_deleted: 0,
      },
      {
        ownerUserId: user?.id,
        ownerNickname: user?.nickname,
        categoryTemplateId: tplId,
        categoryTemplateNames: tplNames,
      },
    );
    if (err) {
      setCreateError(err);
      return;
    }
    setIsCreating(false);
    resetCreateForm();
    setEditingExpenseId(null);
    setSelectedLedgerId(id);
    onLedgerSelected?.(id);
    triggerSync();
  };

  const handleCloseLedger = () => {
    if (!selectedLedger) return;
    if (
      !canManageLedger(
        ledgerMembers,
        selectedLedger.id,
        user?.id,
        selectedLedger.owner_user_id,
      )
    ) {
      window.alert(t("drawer.onlyOwnerCanClose"));
      return;
    }
    if (
      !window.confirm(t("drawer.confirmClose", { name: selectedLedger.name }))
    ) {
      return;
    }
    const err = closeLedger(selectedLedger.id, user?.id, selectedLedger);
    if (err) {
      window.alert(err);
      return;
    }
    setSelectedLedgerId(null);
    setEditingExpenseId(null);
    onLedgerSelected?.(null);
    triggerSync();
  };

  const handleReopenLedger = () => {
    if (!selectedLedger) return;
    if (
      !canManageLedger(
        ledgerMembers,
        selectedLedger.id,
        user?.id,
        selectedLedger.owner_user_id,
      )
    ) {
      window.alert(t("drawer.onlyOwnerCanReopen"));
      return;
    }
    if (
      !window.confirm(t("drawer.confirmReopen", { name: selectedLedger.name }))
    ) {
      return;
    }
    const err = reopenLedger(selectedLedger.id, user?.id, selectedLedger);
    if (err) {
      window.alert(err);
      return;
    }
    triggerSync();
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLedgerId || !newCatName.trim()) return;
    setCatMsg(null);
    saveLedgerCategory({
      id: `ledcat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      ledger_id: selectedLedgerId,
      name: newCatName.trim(),
      is_deleted: 0,
    });
    setNewCatName("");
    triggerSync();
  };

  const handleRenameCategory = (id: string) => {
    if (!selectedLedgerId || !editingCatName.trim()) return;
    setCatMsg(null);
    const existing = selectedLedgerCats.find((c) => c.id === id);
    if (!existing) return;
    saveLedgerCategory({
      ...existing,
      name: editingCatName.trim(),
    });
    setEditingCatId(null);
    setEditingCatName("");
    triggerSync();
  };

  const handleDeleteCategory = (id: string) => {
    setCatMsg(null);
    const err = deleteLedgerCategory(id);
    if (err) {
      setCatMsg(err);
      return;
    }
    triggerSync();
  };

  const editingExpense = useMemo(() => {
    if (!editingExpenseId) return null;
    return (
      selectedLedgerExpenses.find(
        (e) => e.id === editingExpenseId && e.is_deleted !== 1,
      ) || null
    );
  }, [editingExpenseId, selectedLedgerExpenses]);

  const canManageSelected =
    !!selectedLedger &&
    canManageLedger(
      ledgerMembers,
      selectedLedger.id,
      user?.id,
      selectedLedger.owner_user_id,
    ) &&
    !isLedgerStatusClosed(selectedLedger.status);

  const canEditSelected =
    !!selectedLedger &&
    canEditLedger(
      ledgerMembers,
      selectedLedger.id,
      user?.id,
      selectedLedger.owner_user_id,
      selectedLedger.sharing_paused,
      selectedLedger.status,
    );

  const showExpenseTab = !!(canEditSelected || editingExpense);
  const showManageTabs = canManageSelected;
  const showDetailTabs = showManageTabs;
  const activeDetailTab = resolveActiveDetailTab(
    detailTab,
    showExpenseTab,
    showManageTabs,
  );

  const expenseDefaultDateForLedger = selectedLedger
    ? selectedLedger.end_date ||
      maxYmd(todayLocalYmd(), selectedLedger.start_date)
    : todayLocalYmd();

  return {
    user,
    isMobile,
    state,
    deleteLedgerExpense,
    saveLedgerCategoryTemplate,
    triggerSync,
    selectedLedgerId,
    editingExpenseId,
    setEditingExpenseId,
    addExpenseOpen,
    setAddExpenseOpen,
    manageOpen,
    setManageOpen,
    statsOpen,
    setStatsOpen,
    isCreating,
    setIsCreating,
    name,
    setName,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    note,
    setNote,
    createDateError,
    setCreateDateError,
    createError,
    sharedLoadError,
    categoryTemplateId,
    setCategoryTemplateId,
    newCatName,
    setNewCatName,
    editingCatId,
    editingCatName,
    setEditingCatId,
    setEditingCatName,
    catMsg,
    setCatMsg,
    detailTab,
    setDetailTab,
    manageTab,
    setManageTab,
    selectLedger,
    selectedLedger,
    ledgerTotals,
    ledgerSettlement,
    memberNameById,
    catName,
    ledgerExps,
    selectedLedgerCats,
    resetCreateForm,
    templateOptions,
    handleCreate,
    handleCloseLedger,
    handleReopenLedger,
    handleAddCategory,
    handleRenameCategory,
    handleDeleteCategory,
    editingExpense,
    canManageSelected,
    canEditSelected,
    showExpenseTab,
    showManageTabs,
    showDetailTabs,
    activeDetailTab,
    expenseDefaultDateForLedger,
  };
}

export type LedgerBooksDrawerState = ReturnType<
  typeof useLedgerBooksDrawerState
>;
