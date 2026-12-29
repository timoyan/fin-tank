import { useId } from "react";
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
              ? "修正收入"
              : "修正支出"
            : isIncome
              ? "新增收入（連續記帳）"
              : "新增支出（連續記帳）"}
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {flash ? (
            <span style={{ fontSize: "0.7rem", color: "var(--ft-success)" }}>
              已儲存
            </span>
          ) : (
            <span style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}>
              外幣可自動換算台幣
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
              取消修正
            </button>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <span style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
          類型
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
          支出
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
          收入
        </button>
      </div>

      <div style={{ display: "flex", gap: "8px" }}>
        <label
          htmlFor={dateId}
          style={{ flex: 1, fontSize: "0.7rem", color: "var(--ft-text-muted)" }}
        >
          日期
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
          <span>科目</span>
          <div style={{ marginTop: 4 }}>
            <AppSelect
              value={categoryId}
              onChange={onCategoryChange}
              options={categoryOptions}
              placeholder="帳本科目"
              required
              aria-label="帳本科目"
            />
          </div>
        </div>
      </div>
    </>
  );
}
