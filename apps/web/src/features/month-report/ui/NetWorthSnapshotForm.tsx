import currency from "currency.js";
import { useId, useState } from "react";
import type {
  NetWorthSnapshotInput,
  NetWorthSnapshotRecord,
} from "@/shared/model/finance/netWorthHistory";
import { MonthField } from "@/shared/ui/MonthField";
import { ft } from "@/shared/ui/tokens";

export interface NetWorthSnapshotFormProps {
  mode: "create" | "edit";
  currentMonth: string;
  initialSnapshot?: NetWorthSnapshotRecord | null;
  submitting?: boolean;
  embedded?: boolean;
  onSubmit: (
    month: string,
    input: NetWorthSnapshotInput,
  ) => Promise<unknown> | undefined;
  onCancel: () => void;
}

const VALID_YEAR_MONTH_RE = /^(19[7-9]\d|20\d{2}|2100)-(0[1-9]|1[0-2])$/;
const MAX_ABS_AMOUNT = 1_000_000_000_000;

interface FormValues {
  yearMonth: string;
  tanks: string;
  portfolio: string;
  sharedBooks: string;
  loans: string;
}

function initialValuesFrom(
  mode: "create" | "edit",
  currentMonth: string,
  initialSnapshot?: NetWorthSnapshotRecord | null,
): FormValues {
  if (mode === "edit" && initialSnapshot) {
    return {
      yearMonth: initialSnapshot.year_month,
      tanks: String(initialSnapshot.tanks_twd),
      portfolio: String(initialSnapshot.portfolio_twd),
      sharedBooks: String(initialSnapshot.shared_books_twd),
      loans: String(initialSnapshot.loans_twd),
    };
  }
  return {
    yearMonth: currentMonth,
    tanks: "0",
    portfolio: "0",
    sharedBooks: "0",
    loans: "0",
  };
}

function parseField(
  raw: string,
  label: string,
  allowNegative: boolean,
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: `請輸入${label}` };
  const num = Number(trimmed);
  if (!Number.isFinite(num))
    return { ok: false, error: `${label}須為有效數字` };
  if (Math.abs(num) > MAX_ABS_AMOUNT) {
    return { ok: false, error: `${label}超出允許範圍` };
  }
  if (!allowNegative && num < 0) {
    return { ok: false, error: `${label}不可為負數` };
  }
  return { ok: true, value: currency(num).value };
}

export function NetWorthSnapshotForm({
  mode,
  currentMonth,
  initialSnapshot,
  submitting = false,
  embedded = false,
  onSubmit,
  onCancel,
}: NetWorthSnapshotFormProps) {
  const monthFieldId = useId();
  const [values, setValues] = useState<FormValues>(() =>
    initialValuesFrom(mode, currentMonth, initialSnapshot),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleChange =
    (field: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setValidationError(null);
      setValues((prev) => ({ ...prev, [field]: e.target.value }));
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const month = values.yearMonth.trim();
    if (!VALID_YEAR_MONTH_RE.test(month)) {
      setValidationError("月份格式須為合法的 YYYY-MM（例如 2026-06）");
      return;
    }
    if (currentMonth && month > currentMonth) {
      setValidationError("不可建立或編輯未來月份快照");
      return;
    }

    const tanks = parseField(values.tanks, "資產型水箱總額", true);
    if (!tanks.ok) {
      setValidationError(tanks.error);
      return;
    }
    const portfolio = parseField(values.portfolio, "個人投資持倉", false);
    if (!portfolio.ok) {
      setValidationError(portfolio.error);
      return;
    }
    const sharedBooks = parseField(values.sharedBooks, "共享投資權益", false);
    if (!sharedBooks.ok) {
      setValidationError(sharedBooks.error);
      return;
    }
    const loans = parseField(values.loans, "進行中貸款餘額", false);
    if (!loans.ok) {
      setValidationError(loans.error);
      return;
    }

    setValidationError(null);
    await onSubmit(month, {
      tanks_twd: tanks.value,
      portfolio_twd: portfolio.value,
      shared_books_twd: sharedBooks.value,
      loans_twd: loans.value,
    });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className={embedded ? undefined : "glass-panel"}
      aria-label={mode === "edit" ? "編輯淨資產快照" : "補登淨資產快照"}
      style={{
        padding: embedded ? "1.25rem" : "1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        ...(embedded ? {} : { border: `1px solid ${ft.border}` }),
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: ft.text,
          }}
        >
          {mode === "edit"
            ? `編輯 ${values.yearMonth} 快照`
            : "補登歷史／本月快照"}
        </h3>
        <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
          儲存後標記為手動來源
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
          gap: "0.75rem",
        }}
      >
        <label
          htmlFor={monthFieldId}
          style={{ display: "flex", flexDirection: "column", gap: "4px" }}
        >
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            月份（YYYY-MM）
          </span>
          <MonthField
            id={monthFieldId}
            value={values.yearMonth}
            max={currentMonth || undefined}
            disabled={mode === "edit" || submitting}
            onChange={(next) => {
              setValidationError(null);
              setValues((prev) => ({ ...prev, yearMonth: next }));
            }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            資產型水箱（TWD）
          </span>
          <input
            type="number"
            step="any"
            className="ark-input"
            value={values.tanks}
            disabled={submitting}
            onChange={handleChange("tanks")}
            style={{ width: "100%", minHeight: "40px" }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            個人投資持倉（TWD）
          </span>
          <input
            type="number"
            step="any"
            min="0"
            className="ark-input"
            value={values.portfolio}
            disabled={submitting}
            onChange={handleChange("portfolio")}
            style={{ width: "100%", minHeight: "40px" }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            共享投資權益（TWD）
          </span>
          <input
            type="number"
            step="any"
            min="0"
            className="ark-input"
            value={values.sharedBooks}
            disabled={submitting}
            onChange={handleChange("sharedBooks")}
            style={{ width: "100%", minHeight: "40px" }}
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            進行中貸款餘額（TWD）
          </span>
          <input
            type="number"
            step="any"
            min="0"
            className="ark-input"
            value={values.loans}
            disabled={submitting}
            onChange={handleChange("loans")}
            style={{ width: "100%", minHeight: "40px" }}
          />
        </label>
      </div>

      {validationError ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.82rem",
            color: ft.danger,
          }}
        >
          {validationError}
        </p>
      ) : null}

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          className="ft-btn"
          disabled={submitting}
          onClick={onCancel}
          style={{ minHeight: "40px", padding: "0 14px" }}
        >
          取消
        </button>
        <button
          type="submit"
          className="ft-btn ft-btn-primary"
          disabled={submitting}
          style={{ minHeight: "40px", padding: "0 16px" }}
        >
          {submitting ? "儲存中…" : "儲存快照"}
        </button>
      </div>
    </form>
  );
}
