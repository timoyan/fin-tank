import currency from "currency.js";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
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
  t: ReturnType<typeof useTranslation<"report">>["t"],
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed)
    return { ok: false, error: t("netWorth.errRequired", { label }) };
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { ok: false, error: t("netWorth.errInvalidNum", { label }) };
  }
  if (Math.abs(num) > MAX_ABS_AMOUNT) {
    return { ok: false, error: t("netWorth.errOutOfRange", { label }) };
  }
  if (!allowNegative && num < 0) {
    return { ok: false, error: t("netWorth.errNegative", { label }) };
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
  const { t } = useTranslation("report");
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
      setValidationError(t("netWorth.errMonthFormat"));
      return;
    }
    if (currentMonth && month > currentMonth) {
      setValidationError(t("netWorth.errFutureMonth"));
      return;
    }

    const tanks = parseField(
      values.tanks,
      t("netWorth.validationTanks"),
      true,
      t,
    );
    if (!tanks.ok) {
      setValidationError(tanks.error);
      return;
    }
    const portfolio = parseField(
      values.portfolio,
      t("netWorth.validationPortfolio"),
      false,
      t,
    );
    if (!portfolio.ok) {
      setValidationError(portfolio.error);
      return;
    }
    const sharedBooks = parseField(
      values.sharedBooks,
      t("netWorth.validationShared"),
      false,
      t,
    );
    if (!sharedBooks.ok) {
      setValidationError(sharedBooks.error);
      return;
    }
    const loans = parseField(
      values.loans,
      t("netWorth.validationLoans"),
      false,
      t,
    );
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
      aria-label={
        mode === "edit"
          ? t("netWorth.editDialogAria")
          : t("netWorth.createDialogAria")
      }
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
            ? t("netWorth.formEditTitle", { month: values.yearMonth })
            : t("netWorth.formCreateTitle")}
        </h3>
        <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
          {t("netWorth.formSourceHint")}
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
            {t("netWorth.fieldMonth")}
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
            {t("netWorth.fieldTanks")}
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
            {t("netWorth.fieldPortfolio")}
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
            {t("netWorth.fieldShared")}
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
            {t("netWorth.fieldLoans")}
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
          {t("netWorth.cancel")}
        </button>
        <button
          type="submit"
          className="ft-btn ft-btn-primary"
          disabled={submitting}
          style={{ minHeight: "40px", padding: "0 16px" }}
        >
          {submitting ? t("netWorth.saving") : t("netWorth.saveSnapshot")}
        </button>
      </div>
    </form>
  );
}
