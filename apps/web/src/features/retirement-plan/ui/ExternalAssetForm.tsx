import { useState } from "react";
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

const CATEGORY_OPTIONS: Array<{
  value: RetirementExternalAssetCategory;
  label: string;
}> = [
  { value: "insurance", label: "儲蓄險／年金險保單" },
  { value: "pension_account", label: "外部退休專戶" },
  { value: "other", label: "其他退休準備資產" },
];

export function ExternalAssetForm({
  initial,
  onSubmit,
  onCancel,
}: ExternalAssetFormProps) {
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
      setForm((s) => ({ ...s, error: "請輸入資產名稱" }));
      return;
    }
    const val = Number(form.currentValueTwd);
    if (!Number.isFinite(val) || val < 0) {
      setForm((s) => ({ ...s, error: "目前價值須為大於或等於 0 的數字" }));
      return;
    }
    const ret = Number(form.expectedReturnPct);
    if (!Number.isFinite(ret)) {
      setForm((s) => ({ ...s, error: "預期年化報酬率格式不正確" }));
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
        {initial ? "編輯外部退休資產" : "新增外部退休資產"}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "12px",
        }}
      >
        <label style={retirementFieldLabelStyle}>
          <span>資產名稱</span>
          <input
            type="text"
            className="ark-input"
            placeholder="例如：美元利變型儲蓄險"
            value={form.name}
            onChange={(e) =>
              setForm((s) => ({ ...s, name: e.target.value, error: null }))
            }
          />
        </label>

        <div style={retirementFieldLabelStyle}>
          <span>資產類別</span>
          <AppSelect
            aria-label="外部資產類別"
            value={form.category}
            options={CATEGORY_OPTIONS}
            onChange={(v) =>
              setForm((s) => ({
                ...s,
                category: v as RetirementExternalAssetCategory,
              }))
            }
          />
        </div>

        <label style={retirementFieldLabelStyle}>
          <span>目前保單／帳戶價值（約當 TWD）</span>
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
          <span>預估年化報酬率（%）</span>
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
        <span>備註（選填）</span>
        <input
          type="text"
          className="ark-input"
          placeholder="例如：2032 年滿期"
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
          取消
        </button>
        <button
          type="submit"
          className="ft-btn"
          style={retirementPrimaryBtnStyle}
        >
          儲存外部資產
        </button>
      </div>
    </form>
  );
}
