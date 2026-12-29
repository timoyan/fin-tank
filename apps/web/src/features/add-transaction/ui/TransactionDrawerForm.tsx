import type { TFunction } from "i18next";
import type React from "react";
import { useTranslation } from "react-i18next";
import { PersonalCategorySelect } from "@/entities/category";
import { i18n } from "@/shared/i18n";
import { isLiabilityClassification } from "@/shared/model/finance/tankTypes";
import type { Tank, TankTypeDefinition } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { inputStyle } from "./transactionDrawerStyles";

export type FundingSelectGroup = {
  label: string;
  options: { value: string; label: string }[];
};

export type TransactionDrawerFormProps = {
  isEditing: boolean;
  formError: string | null;
  isTransferMode: boolean;
  setIsTransferMode: (v: boolean) => void;
  onCancelEdit: () => void;
  onSave: (e: React.FormEvent) => void;
  newTxDate: string;
  setNewTxDate: (v: string) => void;
  allowPickCategory: boolean;
  categoryId: string;
  onCategoryChange?: (categoryId: string) => void;
  newTxDesc: string;
  setNewTxDesc: (v: string) => void;
  newTxCurrency: string;
  setNewTxCurrency?: (v: string) => void;
  currencyOptions: { value: string; label: string }[];
  handleCurrencyChange: (code: string) => void;
  newTxTankId: string;
  setNewTxTankId: (v: string) => void;
  /** 支付／轉出分組（listPayableFunding／轉帳非卡） */
  sourceFundingGroups: FundingSelectGroup[];
  currencyCode: string;
  sourceTankPlaceholder: string;
  newTxDestTankId: string;
  setNewTxDestTankId: (v: string) => void;
  /** 轉入分組（listTransferEligible） */
  destFundingGroups: FundingSelectGroup[];
  newTxAmount: string;
  setNewTxAmount: (v: string) => void;
};

/** 記帳抽屜：新增／修正表單欄位 */
export function TransactionDrawerForm({
  isEditing,
  formError,
  isTransferMode,
  setIsTransferMode,
  onCancelEdit,
  onSave,
  newTxDate,
  setNewTxDate,
  allowPickCategory,
  categoryId,
  onCategoryChange,
  newTxDesc,
  setNewTxDesc,
  newTxCurrency,
  setNewTxCurrency,
  currencyOptions,
  handleCurrencyChange,
  newTxTankId,
  setNewTxTankId,
  sourceFundingGroups,
  currencyCode,
  sourceTankPlaceholder,
  newTxDestTankId,
  setNewTxDestTankId,
  destFundingGroups,
  newTxAmount,
  setNewTxAmount,
}: TransactionDrawerFormProps) {
  const { t } = useTranslation("ledger");
  const sourceOptionCount = sourceFundingGroups.reduce(
    (n, g) => n + g.options.length,
    0,
  );
  return (
    <div
      style={{
        padding: "1.5rem",
        borderBottom: "1px solid var(--ft-border)",
        backgroundColor: "var(--ft-glass-bg)",
      }}
    >
      <form
        onSubmit={onSave}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {formError ? (
          <p
            style={{
              margin: 0,
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--ft-danger-soft)",
              border: "1px solid var(--ft-danger-border)",
              color: "var(--ft-danger-pale)",
              fontSize: "0.8rem",
            }}
          >
            {formError}
          </p>
        ) : null}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div
            style={{
              fontWeight: 500,
              fontSize: "0.9rem",
              color: isEditing ? "var(--ft-warning)" : "var(--ft-accent)",
            }}
          >
            {isEditing ? t("drawer.editDetail") : t("drawer.newDetail")}
          </div>
          {!isEditing ? (
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.75rem",
                color: "var(--ft-text-dim)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={isTransferMode}
                onChange={(e) => setIsTransferMode(e.target.checked)}
              />
              {t("drawer.transferMode")}
            </label>
          ) : (
            <button
              type="button"
              onClick={onCancelEdit}
              style={{
                background: "transparent",
                border: "1px solid var(--ft-border-muted)",
                color: "var(--ft-text-muted)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.75rem",
                cursor: "pointer",
              }}
            >
              {t("drawer.cancelEdit")}
            </button>
          )}
        </div>
        <DateField
          value={newTxDate}
          onChange={setNewTxDate}
          required
          aria-label={t("drawer.dateAria")}
        />
        {allowPickCategory && !isTransferMode && (
          <PersonalCategorySelect
            mode="payment"
            value={categoryId || ""}
            onChange={(v) => onCategoryChange?.(v)}
            placeholder={t("drawer.pickCategory")}
            required
            aria-label={t("drawer.categoryAria")}
          />
        )}
        <input
          type="text"
          placeholder={t("drawer.descriptionPlaceholder")}
          value={newTxDesc}
          onChange={(e) => setNewTxDesc(e.target.value)}
          style={inputStyle}
          aria-label={t("drawer.descriptionAria")}
        />
        {setNewTxCurrency && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 4,
              fontSize: "0.75rem",
              color: "var(--ft-text-muted)",
            }}
          >
            <span>{t("drawer.currencyLabel")}</span>
            <AppSelect
              value={newTxCurrency}
              onChange={handleCurrencyChange}
              options={currencyOptions}
              aria-label={t("drawer.currencyAria")}
            />
          </div>
        )}
        <AppSelect
          value={newTxTankId}
          onChange={setNewTxTankId}
          placeholder={
            sourceOptionCount === 0
              ? t("drawer.noPayableForCurrency", { currency: currencyCode })
              : sourceTankPlaceholder
          }
          required
          groups={sourceFundingGroups}
          aria-label={t("drawer.sourceAria")}
        />
        {isTransferMode && (
          <AppSelect
            value={newTxDestTankId}
            onChange={setNewTxDestTankId}
            placeholder={t("drawer.destPlaceholder")}
            required
            groups={destFundingGroups}
            aria-label={t("drawer.destAria")}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <input
            type="number"
            step="0.01"
            placeholder={t("drawer.amountPlaceholder")}
            value={newTxAmount}
            onChange={(e) => setNewTxAmount(e.target.value)}
            style={inputStyle}
            required
          />
          <button
            type="submit"
            style={{
              width: "100%",
              padding: "10px 16px",
              minHeight: "var(--ft-control-h)",
              background: isEditing
                ? "var(--ft-warning)"
                : "var(--ft-accent-strong)",
              color: "var(--ft-on-rail)",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              fontWeight: 500,
              boxSizing: "border-box",
            }}
          >
            {isEditing ? t("drawer.update") : t("drawer.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function resolveSourceTankPlaceholder(opts: {
  isTransferMode: boolean;
  categoryType?: string;
  selectedIsLiability: boolean;
  t?: TFunction<"ledger">;
}): string {
  const { isTransferMode, categoryType, selectedIsLiability, t } = opts;
  const tr =
    t ??
    ((key: string, defaultValue: string) =>
      i18n.t(key, { ns: "ledger", defaultValue }));
  if (isTransferMode) {
    return tr("drawer.placeholders.transferSource", "請選擇轉出帳戶");
  }
  if (categoryType === "income") {
    return tr("drawer.placeholders.incomeSource", "請選擇入帳資產帳戶");
  }
  if (selectedIsLiability) {
    return tr("drawer.placeholders.liabilitySource", "請選擇負債帳戶");
  }
  return tr("drawer.placeholders.expenseSource", "請選擇扣款資產帳戶");
}

export function tanksMatchingCurrency(tanks: Tank[], currencyCode: string) {
  return tanks.filter(
    (t) =>
      t.is_deleted !== 1 &&
      (t.currency || "TWD").toUpperCase() === currencyCode,
  );
}

export function isSelectedTankLiability(
  tanks: Tank[],
  tankId: string,
  tankTypes: TankTypeDefinition[],
) {
  const selectedTank = tanks.find((t) => t.id === tankId);
  return (
    selectedTank != null && isLiabilityClassification(selectedTank, tankTypes)
  );
}
