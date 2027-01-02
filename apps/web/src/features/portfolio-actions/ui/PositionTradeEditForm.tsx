import type React from "react";
import { useTranslation } from "react-i18next";
import { PersonalCategorySelect } from "@/entities/category";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export type PositionEditFormState = {
  txId: string;
  kind: "buy" | "sell";
  date: string;
  quantity: string;
  amount: string;
  cashTankId: string;
  realizedCategoryId: string;
};

export function PositionTradeEditForm({
  editDateId,
  editForm,
  editError,
  cashTankOpts,
  onChange,
  onSubmit,
  onCancel,
}: {
  editDateId: string;
  editForm: PositionEditFormState;
  editError: string | null;
  cashTankOpts: { value: string; label: string }[];
  onChange: (next: PositionEditFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("portfolio");

  return (
    <form
      onSubmit={onSubmit}
      style={{
        marginTop: 6,
        padding: "0.6rem",
        borderRadius: 6,
        border: "1px solid var(--ft-accent-soft-strong)",
        background: "var(--ft-accent-soft)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <label
        htmlFor={editDateId}
        style={{
          fontSize: "0.7rem",
          color: "var(--ft-text-dim)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {t("forms.date")}
        <DateField
          id={editDateId}
          value={editForm.date}
          onChange={(date) => onChange({ ...editForm, date })}
          required
        />
      </label>
      <label
        style={{
          fontSize: "0.7rem",
          color: "var(--ft-text-dim)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {t("forms.quantity")}
        <input
          type="number"
          step="any"
          min="0"
          value={editForm.quantity}
          onChange={(e) => onChange({ ...editForm, quantity: e.target.value })}
          required
          style={inputStyle}
        />
      </label>
      <label
        style={{
          fontSize: "0.7rem",
          color: "var(--ft-text-dim)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {t("forms.tradeAmount")}
        <input
          type="number"
          step="any"
          min="0"
          value={editForm.amount}
          onChange={(e) => onChange({ ...editForm, amount: e.target.value })}
          required
          style={inputStyle}
        />
      </label>
      <div
        style={{
          fontSize: "0.7rem",
          color: "var(--ft-text-dim)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        <span>
          {editForm.kind === "buy"
            ? t("forms.debitTank")
            : t("forms.creditTank")}
        </span>
        <AppSelect
          value={editForm.cashTankId}
          onChange={(v) => onChange({ ...editForm, cashTankId: v })}
          required
          options={cashTankOpts}
          aria-label={
            editForm.kind === "buy"
              ? t("forms.debitTank")
              : t("forms.creditTank")
          }
        />
      </div>
      {editForm.kind === "sell" ? (
        <div
          style={{
            fontSize: "0.7rem",
            color: "var(--ft-text-dim)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <span>{t("forms.realizedCategory")}</span>
          <PersonalCategorySelect
            mode="payment"
            value={editForm.realizedCategoryId}
            onChange={(v) => onChange({ ...editForm, realizedCategoryId: v })}
            required
            aria-label={t("forms.realizedCategory")}
          />
        </div>
      ) : null}

      {editError ? (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-danger-text)",
          }}
        >
          {editError}
        </p>
      ) : null}

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 6,
        }}
      >
        <button type="button" style={btnGhost} onClick={onCancel}>
          {t("actions.cancel")}
        </button>
        <button type="submit" style={btnPrimary}>
          {t("actions.save")}
        </button>
      </div>
    </form>
  );
}
