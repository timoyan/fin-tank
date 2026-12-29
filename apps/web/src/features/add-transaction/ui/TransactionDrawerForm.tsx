import type React from "react";
import { PersonalCategorySelect } from "@/entities/category";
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
            {isEditing ? "✏️ 修正明細" : "✨ 新增明細"}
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
              轉帳模式（資產搬家，不計入試算表）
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
              取消修正
            </button>
          )}
        </div>
        <DateField
          value={newTxDate}
          onChange={setNewTxDate}
          required
          aria-label="交易日期"
        />
        {allowPickCategory && !isTransferMode && (
          <PersonalCategorySelect
            mode="payment"
            value={categoryId || ""}
            onChange={(v) => onCategoryChange?.(v)}
            placeholder="請選擇科目"
            required
            aria-label="記帳科目"
          />
        )}
        <input
          type="text"
          placeholder="備註說明..."
          value={newTxDesc}
          onChange={(e) => setNewTxDesc(e.target.value)}
          style={inputStyle}
          aria-label="備註"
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
            <span>幣別（僅顯示同幣別帳戶）</span>
            <AppSelect
              value={newTxCurrency}
              onChange={handleCurrencyChange}
              options={currencyOptions}
              aria-label="幣別"
            />
          </div>
        )}
        <AppSelect
          value={newTxTankId}
          onChange={setNewTxTankId}
          placeholder={
            sourceOptionCount === 0
              ? `該幣別無可支付帳戶（${currencyCode}）`
              : sourceTankPlaceholder
          }
          required
          groups={sourceFundingGroups}
          aria-label="支付來源"
        />
        {isTransferMode && (
          <AppSelect
            value={newTxDestTankId}
            onChange={setNewTxDestTankId}
            placeholder="請選擇轉入帳戶（同幣別、非信用卡）"
            required
            groups={destFundingGroups}
            aria-label="轉入帳戶"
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
            placeholder="金額 (正數)"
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
            {isEditing ? "更新" : "儲存"}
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
}): string {
  const { isTransferMode, categoryType, selectedIsLiability } = opts;
  if (isTransferMode) return "請選擇轉出帳戶";
  if (categoryType === "income") return "請選擇入帳資產帳戶";
  if (selectedIsLiability) return "請選擇負債帳戶";
  return "請選擇扣款資產帳戶";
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
