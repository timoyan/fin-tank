import { useState } from "react";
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
      setForm((s) => ({ ...s, error: "請輸入事件名稱" }));
      return;
    }
    const amt = Number(form.amountTwd);
    if (!Number.isFinite(amt) || amt <= 0) {
      setForm((s) => ({ ...s, error: "金額須大於 0" }));
      return;
    }
    const startAge = Math.round(Number(form.startAge));
    if (!Number.isFinite(startAge) || startAge < 0 || startAge > 120) {
      setForm((s) => ({ ...s, error: "起始年齡須介於 0 至 120 歲" }));
      return;
    }

    let endAge: number | null = null;
    if (form.frequency !== "one_time" && form.endAge.trim() !== "") {
      const parsedEnd = Math.round(Number(form.endAge));
      if (!Number.isFinite(parsedEnd) || parsedEnd < startAge) {
        setForm((s) => ({ ...s, error: "結束年齡不可小於起始年齡" }));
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
        {initial ? "編輯里程碑事件" : "新增里程碑事件"}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
        }}
      >
        <label style={retirementFieldLabelStyle}>
          <span>事件名稱</span>
          <input
            type="text"
            className="ark-input"
            placeholder="例如：子女教育金／房屋修繕"
            value={form.name}
            onChange={(e) =>
              setForm((s) => ({ ...s, name: e.target.value, error: null }))
            }
          />
        </label>

        <div style={retirementFieldLabelStyle}>
          <span>類型</span>
          <AppSelect
            aria-label="事件類別"
            value={form.category}
            options={[
              { value: "milestone", label: "里程碑" },
              { value: "education", label: "教育" },
              { value: "housing", label: "居住／修繕" },
              { value: "insurance", label: "保險滿期" },
              { value: "pension", label: "額外年金" },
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
          <span>方向</span>
          <AppSelect
            aria-label="現金流方向"
            value={form.direction}
            options={[
              { value: "outflow", label: "支出（現金流出）" },
              { value: "inflow", label: "收入（現金流入）" },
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
          <span>頻率</span>
          <AppSelect
            aria-label="事件頻率"
            value={form.frequency}
            options={[
              { value: "one_time", label: "單次（指定年齡）" },
              { value: "monthly", label: "每月（區間）" },
              { value: "yearly", label: "每年（區間）" },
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
          <span>金額（TWD）</span>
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
          <span>開始年齡</span>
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
            <span>結束年齡（含；空白至規劃終點）</span>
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
        <span>隨通膨率逐年調整（取消勾選則維持固定名目金額）</span>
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
          取消
        </button>
        <button
          type="submit"
          className="ft-btn"
          style={retirementPrimaryBtnStyle}
        >
          儲存事件
        </button>
      </div>
    </form>
  );
}
