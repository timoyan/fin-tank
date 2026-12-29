import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { newId } from "@/shared/lib/newId";
import type {
  RetirementExternalAsset,
  RetirementExternalAssetCategory,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import {
  retirementFieldLabelStyle,
  retirementPrimaryBtnStyle,
} from "./retirementUiStyles";

export interface ExternalAssetFormProps {
  initial?: RetirementExternalAsset | null;
  onSubmit: (asset: Omit<RetirementExternalAsset, "updated_at">) => void;
  onCancel: () => void;
}

export function ExternalAssetForm({
  initial,
  onSubmit,
  onCancel,
}: ExternalAssetFormProps) {
  const { t } = useTranslation("retirement");
  const categoryOptions = useMemo<
    Array<{ value: RetirementExternalAssetCategory; label: string }>
  >(
    () => [
      { value: "insurance", label: t("externalForm.catInsurance") },
      { value: "pension_account", label: t("externalForm.catPension") },
      { value: "other", label: t("externalForm.catOther") },
    ],
    [t],
  );
  const [form, setForm] = useState(() => ({
    name: initial?.name ?? "",
    category: (initial?.category ??
      "insurance") as RetirementExternalAssetCategory,
    currentValueTwd: initial ? String(initial.current_value_twd) : "",
    expectedReturnPct: initial ? String(initial.expected_return_pct) : "2.5",
    note: initial?.note ?? "",
    error: null as string | null,
  }));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setForm((s) => ({ ...s, error: t("externalForm.errName") }));
      return;
    }
    const val = Number(form.currentValueTwd);
    if (!Number.isFinite(val) || val < 0) {
      setForm((s) => ({ ...s, error: t("externalForm.errValue") }));
      return;
    }
    const ret = Number(form.expectedReturnPct);
    if (!Number.isFinite(ret)) {
      setForm((s) => ({ ...s, error: t("externalForm.errReturn") }));
      return;
    }

    onSubmit({
      id: initial?.id || newId("ret_ext"),
      name,
      category: form.category,
      current_value_twd: val,
      expected_return_pct: ret,
      note: form.note.trim() || null,
      is_deleted: 0,
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="ft-inline-form-panel"
      style={{ marginBottom: 0, gap: "14px" }}
    >
      <div style={{ fontWeight: 700, fontSize: "0.95rem", color: ft.text }}>
        {initial ? t("externalForm.editTitle") : t("externalForm.addTitle")}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "12px",
        }}
      >
        <label style={retirementFieldLabelStyle}>
          <span>{t("externalForm.nameLabel")}</span>
          <input
            type="text"
            className="ark-input"
            placeholder={t("externalForm.namePlaceholder")}
            value={form.name}
            onChange={(e) =>
              setForm((s) => ({ ...s, name: e.target.value, error: null }))
            }
          />
        </label>

        <div style={retirementFieldLabelStyle}>
          <span>{t("externalForm.categoryLabel")}</span>
          <AppSelect
            aria-label={t("externalForm.categoryAria")}
            value={form.category}
            options={categoryOptions}
            onChange={(v) =>
              setForm((s) => ({
                ...s,
                category: v as RetirementExternalAssetCategory,
              }))
            }
          />
        </div>

        <label style={retirementFieldLabelStyle}>
          <span>{t("externalForm.valueLabel")}</span>
          <input
            type="number"
            min="0"
            step="1"
            className="ark-input"
            placeholder="600000"
            value={form.currentValueTwd}
            onChange={(e) =>
              setForm((s) => ({
                ...s,
                currentValueTwd: e.target.value,
                error: null,
              }))
            }
          />
        </label>

        <label style={retirementFieldLabelStyle}>
          <span>{t("externalForm.returnLabel")}</span>
          <input
            type="number"
            step="0.1"
            className="ark-input"
            value={form.expectedReturnPct}
            onChange={(e) =>
              setForm((s) => ({
                ...s,
                expectedReturnPct: e.target.value,
                error: null,
              }))
            }
          />
        </label>
      </div>

      <label style={retirementFieldLabelStyle}>
        <span>{t("externalForm.noteLabel")}</span>
        <input
          type="text"
          className="ark-input"
          placeholder={t("externalForm.notePlaceholder")}
          value={form.note}
          onChange={(e) => setForm((s) => ({ ...s, note: e.target.value }))}
        />
      </label>

      {form.error && (
        <div style={{ color: ft.dangerPale, fontSize: "0.8125rem" }}>
          {form.error}
        </div>
      )}

      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          onClick={onCancel}
        >
          {t("externalForm.cancel")}
        </button>
        <button
          type="submit"
          className="ft-btn"
          style={retirementPrimaryBtnStyle}
        >
          {t("externalForm.save")}
        </button>
      </div>
    </form>
  );
}
