import { useId } from "react";
import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";

export function LedgerExpenseBasics({
  isEditing,
  isIncome,
  flash,
  date,
  categoryId,
  categoryOptions,
  onCancelEdit,
  onPickExpense,
  onPickIncome,
  onDateChange,
  onCategoryChange,
}: {
  isEditing: boolean;
  isIncome: boolean;
  flash: boolean;
  date: string;
  categoryId: string;
  categoryOptions: { value: string; label: string }[];
  onCancelEdit?: () => void;
  onPickExpense: () => void;
  onPickIncome: () => void;
  onDateChange: (v: string) => void;
  onCategoryChange: (v: string) => void;
}) {
  const { t } = useTranslation("share");
  const dateId = useId();
  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            fontSize: "0.85rem",
            color: isEditing ? "var(--ft-warning)" : "var(--ft-accent-text)",
          }}
        >
          {isEditing
            ? isIncome
              ? t("expenseForm.titleEditIncome")
              : t("expenseForm.titleEditExpense")
            : isIncome
              ? t("expenseForm.titleAddIncome")
              : t("expenseForm.titleAddExpense")}
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {flash ? (
            <span style={{ fontSize: "0.7rem", color: "var(--ft-success)" }}>
              {t("expenseForm.saved")}
            </span>
          ) : (
            <span style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}>
              {t("expenseForm.autoConvertHint")}
            </span>
          )}
          {isEditing && onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              style={{
                background: "transparent",
                border: "1px solid var(--ft-border-muted)",
                color: "var(--ft-text-muted)",
                borderRadius: "4px",
                padding: "2px 8px",
                fontSize: "0.7rem",
              }}
            >
              {t("expenseForm.cancelEdit")}
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <span style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
          {t("expenseForm.type")}
        </span>
        <button
          type="button"
          onClick={onPickExpense}
          style={{
            padding: "4px 10px",
            borderRadius: "6px",
            border: !isIncome
              ? "1px solid var(--ft-accent-soft)"
              : "1px solid var(--ft-glass-border)",
            background: !isIncome ? "var(--ft-accent-soft)" : "transparent",
            color: "var(--ft-text)",
            fontSize: "0.75rem",
            cursor: "pointer",
          }}
        >
          {t("expenseForm.expense")}
        </button>
        <button
          type="button"
          onClick={onPickIncome}
          style={{
            padding: "4px 10px",
            borderRadius: "6px",
            border: isIncome
              ? "1px solid var(--ft-accent-soft)"
              : "1px solid var(--ft-glass-border)",
            background: isIncome ? "var(--ft-accent-soft)" : "transparent",
            color: "var(--ft-text)",
            fontSize: "0.75rem",
            cursor: "pointer",
          }}
        >
          {t("expenseForm.income")}
        </button>
      </div>

      <div style={{ display: "flex", gap: "8px" }}>
        <label
          htmlFor={dateId}
          style={{ flex: 1, fontSize: "0.7rem", color: "var(--ft-text-muted)" }}
        >
          {t("expenseForm.date")}
          <div style={{ marginTop: 4 }}>
            <DateField
              id={dateId}
              value={date}
              onChange={onDateChange}
              required
            />
          </div>
        </label>
        <div
          style={{ flex: 1, fontSize: "0.7rem", color: "var(--ft-text-muted)" }}
        >
          <span>{t("expenseForm.category")}</span>
          <div style={{ marginTop: 4 }}>
            <AppSelect
              value={categoryId}
              onChange={onCategoryChange}
              options={categoryOptions}
              placeholder={t("expenseForm.categoryPlaceholder")}
              required
              aria-label={t("expenseForm.categoryPlaceholder")}
            />
          </div>
        </div>
      </div>
    </>
  );
}
