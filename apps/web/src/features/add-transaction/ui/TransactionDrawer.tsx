import { type FormEvent, useId } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  buildFundingSelectGroups,
  fundingLocationFromTank,
  fundingMatchingCurrency,
  listPayableFunding,
  listTransferEligible,
} from "@/entities/bank";
import type { ActiveCell } from "@/entities/transaction";
import type {
  Bank,
  CategoryGroup,
  CategoryItem,
  FundingLocation,
  Tank,
  TankTypeDefinition,
  Transaction,
} from "@/shared/model/finance/types";
import { useOverlayFocus } from "@/shared/ui/useOverlayFocus";
import {
  isSelectedTankLiability,
  resolveSourceTankPlaceholder,
  TransactionDrawerForm,
  tanksMatchingCurrency,
} from "./TransactionDrawerForm";
import { TransactionRelatedList } from "./TransactionRelatedList";

interface TransactionDrawerProps {
  activeCell: ActiveCell | null;
  onClose: () => void;
  tanks: Tank[];
  banks?: Bank[];
  fundingLocations?: FundingLocation[];
  categories: CategoryItem[];
  /** 科目群組（下拉顯示群組名用） */
  groups?: CategoryGroup[];
  transactions: Transaction[];
  tankTypes?: TankTypeDefinition[];
  onSave: (e: FormEvent) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string) => void;
  editingTxId: string | null;
  onCancelEdit: () => void;
  // Form state
  newTxDate: string;
  setNewTxDate: (v: string) => void;
  newTxDesc: string;
  setNewTxDesc: (v: string) => void;
  newTxAmount: string;
  setNewTxAmount: (v: string) => void;
  newTxTankId: string;
  setNewTxTankId: (v: string) => void;
  isTransferMode: boolean;
  setIsTransferMode: (v: boolean) => void;
  newTxDestTankId: string;
  setNewTxDestTankId: (v: string) => void;
  /** 流水主介面：可自選科目 */
  allowPickCategory?: boolean;
  onCategoryChange?: (categoryId: string) => void;
  /** 隱藏抽屜下方「本月同科目」列表（流水頁已有主列表） */
  hideRelatedList?: boolean;
  /** 記帳幣別 */
  newTxCurrency?: string;
  setNewTxCurrency?: (v: string) => void;
  currencyOptions?: { value: string; label: string }[];
  /** 儲存驗證錯誤（顯示於表單上方） */
  formError?: string | null;
}

export default function TransactionDrawer({
  activeCell,
  onClose,
  tanks,
  banks = [],
  fundingLocations,
  categories,
  groups: _groups = [],
  transactions,
  tankTypes = [],
  onSave,
  onDelete,
  onEdit,
  editingTxId,
  onCancelEdit,
  newTxDate,
  setNewTxDate,
  newTxDesc,
  setNewTxDesc,
  newTxAmount,
  setNewTxAmount,
  newTxTankId,
  setNewTxTankId,
  isTransferMode,
  setIsTransferMode,
  newTxDestTankId,
  setNewTxDestTankId,
  allowPickCategory = false,
  onCategoryChange,
  hideRelatedList = false,
  newTxCurrency = "TWD",
  setNewTxCurrency,
  currencyOptions = [
    { value: "TWD", label: "TWD" },
    { value: "USD", label: "USD" },
    { value: "JPY", label: "JPY" },
    { value: "EUR", label: "EUR" },
    { value: "CAD", label: "CAD" },
  ],
  formError = null,
}: TransactionDrawerProps) {
  const { t } = useTranslation("ledger");
  const titleId = useId();
  const panelRef = useOverlayFocus(activeCell != null, onClose);
  const isEditing = editingTxId != null;
  const currencyCode = (newTxCurrency || "TWD").toUpperCase();
  const tanksForCurrency = tanksMatchingCurrency(tanks, currencyCode);
  const locs =
    fundingLocations && fundingLocations.length > 0
      ? fundingLocations
      : tanks.map((t) => fundingLocationFromTank(t));
  const locsForCurrency = fundingMatchingCurrency(locs, currencyCode);
  const payable = listPayableFunding(locsForCurrency);
  const sourceList = isTransferMode
    ? payable.filter((l) => l.kind !== "credit_card")
    : payable;
  const destList = isTransferMode
    ? listTransferEligible(locsForCurrency, newTxTankId)
    : [];
  const sourceFundingGroups = buildFundingSelectGroups(sourceList, banks);
  const destFundingGroups = buildFundingSelectGroups(destList, banks);
  const activeCategory = activeCell
    ? categories.find((c) => c.id === activeCell.categoryId)
    : undefined;
  const selectedIsLiability = isSelectedTankLiability(
    tanksForCurrency,
    newTxTankId,
    tankTypes,
  );

  const handleCurrencyChange = (code: string) => {
    setNewTxCurrency?.(code);
  };

  const sourceTankPlaceholder = resolveSourceTankPlaceholder({
    isTransferMode,
    categoryType: activeCategory?.type,
    selectedIsLiability,
    t,
  });

  const filteredTxs = activeCell
    ? transactions
        .filter(
          (t) =>
            t.category_id === activeCell.categoryId &&
            t.date.startsWith(activeCell.month.replace(".", "-")) &&
            t.is_deleted === 0 &&
            t.dest_funding_id == null,
        )
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  return createPortal(
    <>
      <button
        type="button"
        className={`drawer-overlay ${activeCell ? "open" : ""}`}
        onClick={onClose}
        aria-hidden
        tabIndex={-1}
      />

      <div
        ref={panelRef}
        className={`drawer-panel ${activeCell ? "open" : ""}`}
        role="dialog"
        aria-modal={activeCell ? true : undefined}
        aria-hidden={activeCell ? undefined : true}
        aria-labelledby={activeCell ? titleId : undefined}
        tabIndex={activeCell ? -1 : undefined}
      >
        {activeCell && (
          <>
            <div
              style={{
                padding: "1.5rem",
                borderBottom: "1px solid var(--ft-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <h3 id={titleId} style={{ margin: 0 }}>
                  {allowPickCategory
                    ? isEditing
                      ? t("drawer.editTitle")
                      : t("drawer.newTitle")
                    : t("drawer.cellTitle", {
                        category: activeCell.categoryName,
                        month: activeCell.month.replace(".", "-"),
                      })}
                </h3>
                {activeCell.categoryName.includes("投資") ||
                activeCell.categoryName.includes("基金") ? (
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "0.75rem",
                      color: "var(--ft-text-muted)",
                    }}
                  >
                    {t("drawer.investmentHint")}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={t("drawer.close")}
                onClick={onClose}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--ft-text-dim)",
                  fontSize: "1.05rem",
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            <TransactionDrawerForm
              isEditing={isEditing}
              formError={formError}
              isTransferMode={isTransferMode}
              setIsTransferMode={setIsTransferMode}
              onCancelEdit={onCancelEdit}
              onSave={onSave}
              newTxDate={newTxDate}
              setNewTxDate={setNewTxDate}
              allowPickCategory={allowPickCategory}
              categoryId={activeCell.categoryId}
              onCategoryChange={onCategoryChange}
              newTxDesc={newTxDesc}
              setNewTxDesc={setNewTxDesc}
              newTxCurrency={newTxCurrency}
              setNewTxCurrency={setNewTxCurrency}
              currencyOptions={currencyOptions}
              handleCurrencyChange={handleCurrencyChange}
              newTxTankId={newTxTankId}
              setNewTxTankId={setNewTxTankId}
              sourceFundingGroups={sourceFundingGroups}
              currencyCode={currencyCode}
              sourceTankPlaceholder={sourceTankPlaceholder}
              newTxDestTankId={newTxDestTankId}
              setNewTxDestTankId={setNewTxDestTankId}
              destFundingGroups={destFundingGroups}
              newTxAmount={newTxAmount}
              setNewTxAmount={setNewTxAmount}
            />

            <TransactionRelatedList
              filteredTxs={filteredTxs}
              categories={categories}
              editingTxId={editingTxId}
              onEdit={onEdit}
              onDelete={onDelete}
              hideRelatedList={hideRelatedList}
              isEditing={isEditing}
            />
          </>
        )}
      </div>
    </>,
    document.body,
  );
}
