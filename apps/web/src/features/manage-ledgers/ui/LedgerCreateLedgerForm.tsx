import type React from "react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { inputStyle } from "./ledgerBooksDrawerStyles";

export interface LedgerCreateLedgerFormProps {
  name: string;
  setName: (v: string) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  /** 空字串＝系統預設 */
  categoryTemplateId: string;
  setCategoryTemplateId: (v: string) => void;
  templateOptions: Array<{ value: string; label: string }>;
  createDateError: string | null;
  setCreateDateError: (v: string | null) => void;
  createError: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export function LedgerCreateLedgerForm({
  name,
  setName,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  note,
  setNote,
  categoryTemplateId,
  setCategoryTemplateId,
  templateOptions,
  createDateError,
  setCreateDateError,
  createError,
  onSubmit,
  onCancel,
}: LedgerCreateLedgerFormProps) {
  const { t } = useTranslation("share");
  const startId = useId();
  const endId = useId();
  return (
    <form
      onSubmit={onSubmit}
      style={{ display: "flex", flexDirection: "column", gap: "10px" }}
    >
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        {t("createForm.name")}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("createForm.namePlaceholder")}
          style={{ ...inputStyle, marginTop: 4 }}
          required
        />
      </label>
      <div style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        {t("createForm.categoryTemplate")}
        <div style={{ marginTop: 4 }}>
          <AppSelect
            value={categoryTemplateId}
            onChange={setCategoryTemplateId}
            options={[
              { value: "", label: t("createForm.systemDefault") },
              ...templateOptions,
            ]}
            aria-label={t("createForm.categoryTemplate")}
          />
        </div>
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <label
          htmlFor={startId}
          style={{
            flex: 1,
            fontSize: "0.75rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("createForm.start")}
          <div style={{ marginTop: 4 }}>
            <DateField
              id={startId}
              value={startDate}
              onChange={(next) => {
                setStartDate(next);
                if (endDate && endDate < next) {
                  setCreateDateError(t("createForm.endBeforeStart"));
                } else {
                  setCreateDateError(null);
                }
              }}
              required
            />
          </div>
        </label>
        <label
          htmlFor={endId}
          style={{
            flex: 1,
            fontSize: "0.75rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("createForm.endOptional")}
          <div style={{ marginTop: 4 }}>
            <DateField
              id={endId}
              value={endDate}
              onChange={(next) => {
                setEndDate(next);
                if (next && next < startDate) {
                  setCreateDateError(t("createForm.endBeforeStart"));
                } else {
                  setCreateDateError(null);
                }
              }}
            />
          </div>
        </label>
      </div>
      {createDateError ? (
        <div style={{ fontSize: "0.75rem", color: "var(--ft-danger-text)" }}>
          {createDateError}
        </div>
      ) : null}
      {createError ? (
        <div
          style={{ fontSize: "0.75rem", color: "var(--ft-danger-text)" }}
          role="alert"
        >
          {createError}
        </div>
      ) : null}
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        {t("createForm.note")}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          style={{ ...inputStyle, marginTop: 4 }}
        />
      </label>
      <div style={{ display: "flex", gap: "8px" }}>
        <button
          type="button"
          onClick={onCancel}
          style={{
            flex: 1,
            padding: "8px",
            borderRadius: "6px",
            border: "1px solid var(--ft-border-muted)",
            background: "transparent",
            color: "var(--ft-text-muted)",
            cursor: "pointer",
          }}
        >
          {t("createForm.cancel")}
        </button>
        <button
          type="submit"
          style={{
            flex: 1,
            padding: "8px",
            borderRadius: "6px",
            border: "none",
            background: "var(--ft-accent-strong)",
            color: "var(--ft-on-rail)",
            cursor: "pointer",
            fontWeight: 500,
          }}
        >
          {t("createForm.submit")}
        </button>
      </div>
    </form>
  );
}
