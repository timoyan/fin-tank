import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import type { LedgerExpense } from "@/shared/model/finance/types";
import { LedgerExpenseBasics } from "./LedgerExpenseBasics";
import { LedgerExpenseCurrency } from "./LedgerExpenseCurrency";
import { LedgerExpenseReadOnlyView } from "./LedgerExpenseReadOnlyView";
import { LedgerExpenseReceiptsSection } from "./LedgerExpenseReceiptsSection";
import LedgerSplitEditor from "./LedgerSplitEditor";
import { inputStyle } from "./ledgerExpenseFormHelpers";
import { useLedgerExpenseFormState } from "./useLedgerExpenseFormState";
import { useLedgerExpenseReceipts } from "./useLedgerExpenseReceipts";

export type LedgerExpenseFormProps = {
  ledgerId: string;
  defaultDate?: string;
  editing?: LedgerExpense | null;
  onCancelEdit?: () => void;
  onSaved?: () => void;
  user?: AuthUser | null;
  /** Viewer／已結算等：可看收據，不可改 */
  readOnly?: boolean;
};

/** 共享帳本連續記帳／修正：外幣有填、台幣空白時用匯率表換算 */
export default function LedgerExpenseForm({
  ledgerId,
  defaultDate,
  editing = null,
  onCancelEdit,
  onSaved,
  user = null,
  readOnly = false,
}: LedgerExpenseFormProps) {
  const { t } = useTranslation("share");
  const form = useLedgerExpenseFormState({
    ledgerId,
    defaultDate,
    editing,
    onSaved,
    user,
    readOnly,
  });

  const receipts = useLedgerExpenseReceipts({
    ledgerId,
    expenseId: form.expenseId,
    isEditing: form.isEditing,
    editing,
    receipts: form.receipts,
    setReceipts: form.setReceipts,
    entrySource: form.entrySource,
    setEntrySource: form.setEntrySource,
    date: form.date,
    categoryId: form.categoryId,
    fallbackCategoryId: form.activeCats[0]?.id || "",
    entryType: form.entryType,
    amountTwd: form.amountTwd,
    amountForeign: form.amountForeign,
    feeTwd: form.feeTwd,
    desc: form.desc,
    isIncome: form.isIncome,
    saveLedgerExpense: form.saveLedgerExpense,
  });

  if (readOnly && !form.isEditing) {
    return null;
  }

  if (readOnly && form.isEditing) {
    return (
      <LedgerExpenseReadOnlyView
        isIncome={form.isIncome}
        onCancelEdit={onCancelEdit}
        date={form.date}
        catName={form.catName}
        amountTwd={form.amountTwd}
        feeTwd={form.feeTwd}
        amountForeign={form.amountForeign}
        foreignCurrency={form.foreignCurrency}
        desc={form.desc}
        receipts={form.receipts}
        receiptError={receipts.receiptError}
        ledgerId={ledgerId}
        expenseId={form.expenseId}
      />
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        padding: "12px",
        borderRadius: "8px",
        border: form.flash
          ? "1px solid var(--ft-accent-soft)"
          : form.isEditing
            ? "1px solid var(--ft-accent-soft)"
            : "1px solid var(--ft-accent-border)",
        background: form.flash
          ? "var(--ft-accent-soft)"
          : form.isEditing
            ? "var(--ft-accent-soft)"
            : "var(--ft-accent-soft)",
        transition: "border-color 0.2s ease, background 0.2s ease",
      }}
    >
      <LedgerExpenseBasics
        isEditing={form.isEditing}
        isIncome={form.isIncome}
        flash={form.flash}
        date={form.date}
        categoryId={form.categoryId}
        categoryOptions={form.activeCats.map((c) => ({
          value: c.id,
          label: c.name,
        }))}
        onCancelEdit={onCancelEdit}
        onPickExpense={form.pickExpense}
        onPickIncome={form.pickIncome}
        onDateChange={form.setDate}
        onCategoryChange={form.setCategoryId}
      />

      <LedgerExpenseCurrency
        amountForeign={form.amountForeign}
        foreignCurrency={form.foreignCurrency}
        amountTwd={form.amountTwd}
        feeTwd={form.feeTwd}
        rateHint={form.rateHint}
        isIncome={form.isIncome}
        onForeignAmountChange={form.setAmountForeign}
        onForeignCurrencyChange={form.setForeignCurrency}
        onTwdChange={form.onTwdChange}
        onFeeChange={form.setFeeTwd}
      />

      <LedgerSplitEditor
        title={
          form.isIncome
            ? t("expenseForm.paidInTitle")
            : t("expenseForm.paidTitle")
        }
        helper={
          form.isIncome
            ? t("expenseForm.paidInHelper")
            : t("expenseForm.paidHelper")
        }
        rows={form.payRows}
        onChange={form.setPayRows}
        parties={form.parties}
        currentUserId={user?.id}
        cost={form.costPreview}
        soloLabel={form.multi ? undefined : t("expenseForm.soloLabel")}
        showQuickEvenSplit={form.multi}
      />

      {!form.isIncome ? (
        <LedgerSplitEditor
          title={t("expenseForm.shareTitle")}
          helper={t("expenseForm.shareHelper")}
          rows={form.shareRows}
          onChange={form.setShareRows}
          parties={form.parties}
          currentUserId={user?.id}
          cost={form.costPreview}
          soloLabel={form.multi ? undefined : t("expenseForm.soloLabel")}
          showQuickEvenSplit={form.multi}
          onCopyFromPay={form.multi ? form.copyShareFromPay : undefined}
        />
      ) : null}

      {form.splitError ? (
        <div style={{ fontSize: "0.75rem", color: "var(--ft-danger-text)" }}>
          {form.splitError}
        </div>
      ) : null}

      <label style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
        {t("expenseForm.note")}
        <input
          type="text"
          value={form.desc}
          onChange={(e) => form.setDesc(e.target.value)}
          placeholder={t("expenseForm.notePlaceholder")}
          style={{ ...inputStyle, marginTop: 4 }}
        />
      </label>

      <LedgerExpenseReceiptsSection
        receipts={form.receipts}
        isEditing={form.isEditing}
        receiptBusy={receipts.receiptBusy}
        canAddReceipt={receipts.canAddReceipt}
        receiptUsage={receipts.receiptUsage}
        receiptError={receipts.receiptError}
        ledgerId={ledgerId}
        expenseId={form.expenseId}
        detail={[form.date, form.catName, form.desc]
          .map((part) => part.trim())
          .filter(Boolean)
          .join(" ")}
        fileInputRef={receipts.fileInputRef}
        onPickFiles={(files) => void receipts.handleReceiptFiles(files)}
        onDelete={(id) => void receipts.handleDeleteReceipt(id)}
      />

      <button
        type="submit"
        style={{
          padding: "10px 16px",
          background: form.isEditing
            ? "var(--ft-warning)"
            : "var(--ft-accent-strong)",
          color: "var(--ft-on-rail)",
          border: "none",
          borderRadius: "6px",
          cursor: "pointer",
          fontWeight: 600,
        }}
      >
        {form.isEditing
          ? t("expenseForm.submitUpdate")
          : t("expenseForm.submitSaveContinue")}
      </button>
    </form>
  );
}
