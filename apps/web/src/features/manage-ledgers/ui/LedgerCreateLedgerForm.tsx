import type React from "react";
import { useId } from "react";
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
  const startId = useId();
  const endId = useId();
  return (
    <form
      onSubmit={onSubmit}
      style={{ display: "flex", flexDirection: "column", gap: "10px" }}
    >
      <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        名稱
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例：2026 東京"
          style={{ ...inputStyle, marginTop: 4 }}
          required
        />
      </label>
      <div style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
        科目範本
        <div style={{ marginTop: 4 }}>
          <AppSelect
            value={categoryTemplateId}
            onChange={setCategoryTemplateId}
            options={[{ value: "", label: "系統預設" }, ...templateOptions]}
            aria-label="科目範本"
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
          開始
          <div style={{ marginTop: 4 }}>
            <DateField
              id={startId}
              value={startDate}
              onChange={(next) => {
                setStartDate(next);
                if (endDate && endDate < next) {
                  setCreateDateError("結束日不得早於開始日");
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
          結束（可空）
          <div style={{ marginTop: 4 }}>
            <DateField
              id={endId}
              value={endDate}
              onChange={(next) => {
                setEndDate(next);
                if (next && next < startDate) {
                  setCreateDateError("結束日不得早於開始日");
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
        備註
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
          取消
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
          建立
        </button>
      </div>
    </form>
  );
}
