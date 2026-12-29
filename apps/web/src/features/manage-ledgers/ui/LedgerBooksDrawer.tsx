import { useTranslation } from "react-i18next";
import { isLedgerStatusClosed } from "@/entities/ledger";
import { LedgerBooksDetailTabs } from "./LedgerBooksDetailTabs";
import { LedgerBooksDrawerHeader } from "./LedgerBooksDrawerHeader";
import { LedgerBooksExpenseListColumn } from "./LedgerBooksExpenseListColumn";
import { LedgerBooksMobileDialogs } from "./LedgerBooksMobileDialogs";
import { LedgerCategoriesPanel } from "./LedgerCategoriesPanel";
import { LedgerCreateLedgerForm } from "./LedgerCreateLedgerForm";
import { LedgerDetailStatusBanners } from "./LedgerDetailStatusBanners";
import LedgerExpenseForm from "./LedgerExpenseForm";
import LedgerMembersPanel from "./LedgerMembersPanel";
import { useLedgerBooksDrawerState } from "./useLedgerBooksDrawerState";

interface LedgerBooksDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialLedgerId?: string | null;
  startCreating?: boolean;
  onLedgerSelected?: (ledgerId: string | null) => void;
}

export default function LedgerBooksDrawer({
  isOpen,
  onClose,
  initialLedgerId = null,
  startCreating = false,
  onLedgerSelected,
}: LedgerBooksDrawerProps) {
  const { t } = useTranslation("share");
  const s = useLedgerBooksDrawerState({
    isOpen,
    initialLedgerId,
    startCreating,
    onLedgerSelected,
  });

  if (!isOpen) return null;

  const {
    user,
    isMobile,
    state,
    deleteLedgerExpense,
    saveLedgerCategoryTemplate,
    triggerSync,
    selectedLedger,
    ledgerTotals,
    ledgerSettlement,
    memberNameById,
    catName,
    ledgerExps,
    selectedLedgerCats,
    isCreating,
    name,
    setName,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    note,
    setNote,
    categoryTemplateId,
    setCategoryTemplateId,
    templateOptions,
    createDateError,
    setCreateDateError,
    createError,
    sharedLoadError,
    handleCreate,
    resetCreateForm,
    setIsCreating,
    selectLedger,
    handleCloseLedger,
    handleReopenLedger,
    newCatName,
    setNewCatName,
    editingCatId,
    editingCatName,
    setEditingCatId,
    setEditingCatName,
    catMsg,
    setCatMsg,
    handleAddCategory,
    handleRenameCategory,
    handleDeleteCategory,
    editingExpenseId,
    setEditingExpenseId,
    setAddExpenseOpen,
    setManageOpen,
    setStatsOpen,
    detailTab,
    setDetailTab,
    manageTab,
    setManageTab,
    addExpenseOpen,
    manageOpen,
    statsOpen,
    editingExpense,
    canManageSelected,
    canEditSelected,
    showExpenseTab,
    showDetailTabs,
    activeDetailTab,
    expenseDefaultDateForLedger,
  } = s;

  const membersPanel =
    selectedLedger && canManageSelected ? (
      <LedgerMembersPanel
        key={selectedLedger.id}
        ledgerId={selectedLedger.id}
        user={user}
        embedded
      />
    ) : null;

  const categoriesPanel =
    selectedLedger && canManageSelected ? (
      <LedgerCategoriesPanel
        categories={selectedLedgerCats}
        newCatName={newCatName}
        setNewCatName={setNewCatName}
        editingCatId={editingCatId}
        editingCatName={editingCatName}
        setEditingCatId={setEditingCatId}
        setEditingCatName={setEditingCatName}
        catMsg={catMsg}
        setCatMsg={setCatMsg}
        onAdd={handleAddCategory}
        onRename={handleRenameCategory}
        onDelete={handleDeleteCategory}
        isOwner={canManageSelected}
        onSaveAsTemplate={(templateName) => {
          const names = selectedLedgerCats.map((c) => c.name);
          const err = saveLedgerCategoryTemplate({
            id: `lctpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
            name: templateName,
            names,
            is_deleted: 0,
          });
          if (err) return err;
          triggerSync();
          return null;
        }}
      />
    ) : null;

  const expensePanel =
    selectedLedger && (canEditSelected || editingExpense) ? (
      <LedgerExpenseForm
        key={editingExpense?.id || selectedLedger.id}
        ledgerId={selectedLedger.id}
        defaultDate={expenseDefaultDateForLedger}
        editing={editingExpense}
        onCancelEdit={() => setEditingExpenseId(null)}
        onSaved={() => setEditingExpenseId(null)}
        user={user}
        readOnly={!canEditSelected || !!editingExpense?.settled_tx_id}
      />
    ) : selectedLedger ? (
      <p style={{ fontSize: "0.8rem", color: "var(--ft-text-faint)" }}>
        {isLedgerStatusClosed(selectedLedger.status)
          ? t("drawer.readOnlyClosed")
          : selectedLedger.sharing_paused === 1
            ? t("drawer.readOnlyPaused")
            : t("drawer.readOnlyMember")}
      </p>
    ) : null;

  const panel = (
    <div
      className="glass-panel"
      style={{
        height: "100%",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        boxSizing: "border-box",
        overscrollBehavior: "contain",
      }}
    >
      <LedgerBooksDrawerHeader
        isMobile={isMobile}
        isInline
        selectedLedger={selectedLedger}
        isCreating={isCreating}
        ledgerMembers={state.ledgerMembers}
        userId={user?.id}
        onClose={onClose}
        onCloseLedger={handleCloseLedger}
        onReopenLedger={handleReopenLedger}
        onBackToList={() => selectLedger(null)}
        onMobileBack={() => {
          if (isCreating) {
            setIsCreating(false);
            resetCreateForm();
          }
          selectLedger(null);
        }}
      />

      <div
        style={{
          padding: isMobile ? "0.75rem" : "1.25rem 1.5rem",
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflowY: selectedLedger && ledgerTotals ? "hidden" : "auto",
        }}
      >
        {sharedLoadError ? (
          <p
            role="status"
            style={{
              color: "var(--ft-danger-text)",
              margin: "0 0 0.75rem",
              fontSize: "0.85rem",
              flexShrink: 0,
            }}
          >
            {sharedLoadError}
          </p>
        ) : null}
        {!selectedLedger && !isCreating ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "12px",
              color: "var(--ft-text-faint)",
              fontSize: "0.9rem",
            }}
          >
            <p style={{ margin: 0 }}>{t("drawer.selectPrompt")}</p>
          </div>
        ) : null}

        {isCreating ? (
          <LedgerCreateLedgerForm
            name={name}
            setName={setName}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            note={note}
            setNote={setNote}
            categoryTemplateId={categoryTemplateId}
            setCategoryTemplateId={setCategoryTemplateId}
            templateOptions={templateOptions}
            createDateError={createDateError}
            setCreateDateError={setCreateDateError}
            createError={createError}
            onSubmit={handleCreate}
            onCancel={() => {
              setIsCreating(false);
              resetCreateForm();
              onLedgerSelected?.(null);
            }}
          />
        ) : null}

        {selectedLedger && ledgerTotals ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
            }}
          >
            <LedgerDetailStatusBanners
              selectedLedger={selectedLedger}
              ledgerMembers={state.ledgerMembers}
              userId={user?.id}
            />

            <div
              style={{
                display: isMobile ? "flex" : "grid",
                flexDirection: isMobile ? "column" : undefined,
                gridTemplateColumns: isMobile
                  ? undefined
                  : "minmax(0, 1.1fr) minmax(0, 0.9fr)",
                gap: "16px",
                alignItems: "stretch",
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
              }}
            >
              <LedgerBooksExpenseListColumn
                isMobile={isMobile}
                selectedLedger={selectedLedger}
                ledgerMembers={state.ledgerMembers}
                userId={user?.id}
                ledgerExps={ledgerExps}
                catName={catName}
                memberNameById={memberNameById}
                editingExpenseId={editingExpenseId}
                setEditingExpenseId={setEditingExpenseId}
                setAddExpenseOpen={setAddExpenseOpen}
                setManageOpen={setManageOpen}
                setStatsOpen={setStatsOpen}
                setDetailTab={setDetailTab}
                setManageTab={setManageTab}
                deleteLedgerExpense={deleteLedgerExpense}
              />

              <LedgerBooksDetailTabs
                isMobile={isMobile}
                showDetailTabs={showDetailTabs}
                showExpenseTab={showExpenseTab}
                activeDetailTab={activeDetailTab}
                detailTab={detailTab}
                setDetailTab={setDetailTab}
                expensePanel={expensePanel}
                membersPanel={membersPanel}
                categoriesPanel={categoriesPanel}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  const mobileDialogs = (
    <LedgerBooksMobileDialogs
      isMobile={isMobile}
      selectedLedger={selectedLedger}
      ledgerTotals={ledgerTotals}
      ledgerSettlement={ledgerSettlement}
      ledgerExps={ledgerExps}
      memberNameById={memberNameById}
      catName={catName}
      ledgerMembers={state.ledgerMembers}
      user={user}
      expenseDefaultDateForLedger={expenseDefaultDateForLedger}
      addExpenseOpen={addExpenseOpen}
      setAddExpenseOpen={setAddExpenseOpen}
      editingExpense={editingExpense}
      setEditingExpenseId={setEditingExpenseId}
      manageOpen={manageOpen}
      setManageOpen={setManageOpen}
      manageTab={manageTab}
      setManageTab={setManageTab}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      membersPanel={membersPanel}
      categoriesPanel={categoriesPanel}
    />
  );

  return (
    <>
      {panel}
      {mobileDialogs}
    </>
  );
}
