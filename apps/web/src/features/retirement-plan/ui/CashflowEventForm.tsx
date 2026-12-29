import { useState } from "react";
import { useTranslation } from "react-i18next";
import { newId } from "@/shared/lib/newId";
import type {
  RetirementCashflowDirection,
  RetirementCashflowEvent,
  RetirementCashflowEventCategory,
  RetirementCashflowFrequency,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import {
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementPrimaryBtnStyle,
} from "./retirementUiStyles";

export interface CashflowEventFormProps {
  initial?: RetirementCashflowEvent | null;
  defaultStartAge: number;
  onSubmit: (event: Omit<RetirementCashflowEvent, "updated_at">) => void;
  onCancel: () => void;
}

export function CashflowEventForm({
  initial,
  defaultStartAge,
  onSubmit,
  onCancel,
}: CashflowEventFormProps) {
  const { t } = useTranslation("retirement");
  const [form, setForm] = useState(() => ({
    name: initial?.name ?? "",
    category: (initial?.category ??
      "milestone") as RetirementCashflowEventCategory,
    direction: (initial?.direction ?? "outflow") as RetirementCashflowDirection,
    frequency: (initial?.frequency ??
      "one_time") as RetirementCashflowFrequency,
    amountTwd: initial ? String(initial.amount_twd) : "",
    startAge: initial ? String(initial.start_age) : String(defaultStartAge),
    endAge:
      initial?.end_age !== null && initial?.end_age !== undefined
        ? String(initial.end_age)
        : "",
    adjustForInflation: initial?.adjust_for_inflation ?? true,
    error: null as string | null,
  }));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setForm((s) => ({ ...s, error: t("eventForm.errName") }));
      return;
    }
    const amt = Number(form.amountTwd);
    if (!Number.isFinite(amt) || amt <= 0) {
      setForm((s) => ({ ...s, error: t("eventForm.errAmount") }));
      return;
    }
    const startAge = Math.round(Number(form.startAge));
    if (!Number.isFinite(startAge) || startAge < 0 || startAge > 120) {
      setForm((s) => ({ ...s, error: t("eventForm.errStartAge") }));
      return;
    }

    let endAge: number | null = null;
    if (form.frequency !== "one_time" && form.endAge.trim() !== "") {
      const parsedEnd = Math.round(Number(form.endAge));
      if (!Number.isFinite(parsedEnd) || parsedEnd < startAge) {
        setForm((s) => ({ ...s, error: t("eventForm.errEndAge") }));
        return;
      }
      endAge = parsedEnd;
    }

    onSubmit({
      id: initial?.id || newId("ret_evt"),
      name,
      category: form.category,
      direction: form.direction,
      frequency: form.frequency,
      amount_twd: amt,
      start_age: startAge,
      end_age: endAge,
      adjust_for_inflation: form.adjustForInflation,
      is_deleted: 0,
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="ft-inline-form-panel"
      style={{ display: "grid", gap: "14px", padding: "16px 18px" }}
    >
      <div style={{ fontWeight: 700, fontSize: "0.95rem", color: ft.text }}>
        {initial ? t("eventForm.editTitle") : t("eventForm.addTitle")}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
        }}
      >
        <label style={retirementFieldLabelStyle}>
          <span>{t("eventForm.nameLabel")}</span>
          <input
            type="text"
            className="ark-input"
            placeholder={t("eventForm.namePlaceholder")}
            value={form.name}
            onChange={(e) =>
              setForm((s) => ({ ...s, name: e.target.value, error: null }))
            }
          />
        </label>

        <div style={retirementFieldLabelStyle}>
          <span>{t("eventForm.categoryLabel")}</span>
          <AppSelect
            aria-label={t("eventForm.categoryAria")}
            value={form.category}
            options={[
              { value: "milestone", label: t("eventForm.catMilestone") },
              { value: "education", label: t("eventForm.catEducation") },
              { value: "housing", label: t("eventForm.catHousing") },
              { value: "insurance", label: t("eventForm.catInsurance") },
              { value: "pension", label: t("eventForm.catPension") },
            ]}
            onChange={(v) =>
              setForm((s) => ({
                ...s,
                category: v as RetirementCashflowEventCategory,
              }))
            }
          />
        </div>

        <div style={retirementFieldLabelStyle}>
          <span>{t("eventForm.directionLabel")}</span>
          <AppSelect
            aria-label={t("eventForm.directionAria")}
            value={form.direction}
            options={[
              { value: "outflow", label: t("eventForm.dirOutflow") },
              { value: "inflow", label: t("eventForm.dirInflow") },
            ]}
            onChange={(v) =>
              setForm((s) => ({
                ...s,
                direction: v as RetirementCashflowDirection,
              }))
            }
          />
        </div>

        <div style={retirementFieldLabelStyle}>
          <span>{t("eventForm.frequencyLabel")}</span>
          <AppSelect
            aria-label={t("eventForm.frequencyAria")}
            value={form.frequency}
            options={[
              { value: "one_time", label: t("eventForm.freqOneTime") },
              { value: "monthly", label: t("eventForm.freqMonthly") },
              { value: "yearly", label: t("eventForm.freqYearly") },
            ]}
            onChange={(v) =>
              setForm((s) => ({
                ...s,
                frequency: v as RetirementCashflowFrequency,
              }))
            }
          />
        </div>

        <label style={retirementFieldLabelStyle}>
          <span>{t("eventForm.amountLabel")}</span>
          <input
            type="number"
            min="1"
            className="ark-input"
            value={form.amountTwd}
            onChange={(e) =>
              setForm((s) => ({ ...s, amountTwd: e.target.value, error: null }))
            }
          />
        </label>

        <label style={retirementFieldLabelStyle}>
          <span>{t("eventForm.startAgeLabel")}</span>
          <input
            type="number"
            min="0"
            max="120"
            className="ark-input"
            value={form.startAge}
            onChange={(e) =>
              setForm((s) => ({ ...s, startAge: e.target.value, error: null }))
            }
          />
        </label>

        {form.frequency !== "one_time" && (
          <label style={retirementFieldLabelStyle}>
            <span>{t("eventForm.endAgeLabel")}</span>
            <input
              type="number"
              min="0"
              max="120"
              className="ark-input"
              value={form.endAge}
              onChange={(e) =>
                setForm((s) => ({ ...s, endAge: e.target.value, error: null }))
              }
            />
          </label>
        )}
      </div>

      <label
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "8px",
          minHeight: 28,
          fontSize: "0.875rem",
          color: ft.text,
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          style={retirementCheckboxStyle}
          checked={form.adjustForInflation}
          onChange={(e) =>
            setForm((s) => ({ ...s, adjustForInflation: e.target.checked }))
          }
        />
        <span>{t("eventForm.inflationCheckbox")}</span>
      </label>

      {form.error && (
        <div style={{ color: ft.dangerText, fontSize: "0.8125rem" }}>
          {form.error}
        </div>
      )}

      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          onClick={onCancel}
        >
          {t("eventForm.cancel")}
        </button>
        <button
          type="submit"
          className="ft-btn"
          style={retirementPrimaryBtnStyle}
        >
          {t("eventForm.save")}
        </button>
      </div>
    </form>
  );
}
