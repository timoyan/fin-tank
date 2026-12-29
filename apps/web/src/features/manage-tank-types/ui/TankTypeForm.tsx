import type React from "react";
import { useState } from "react";
import type {
  TankClassification,
  TankTypeDefinition,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";

export type TankTypeFormProps = {
  initialData?: TankTypeDefinition | null;
  submitError?: string | null;
  onSubmit: (data: {
    id: string;
    name: string;
    classification: TankClassification;
    can_payoff: number;
    can_use_for_investment: number;
  }) => void;
  onCancel: () => void;
};

export function TankTypeForm({
  initialData,
  submitError,
  onSubmit,
  onCancel,
}: TankTypeFormProps) {
  const isEdit = !!initialData;

  const [id, setId] = useState(initialData?.id || "");
  const [name, setName] = useState(initialData?.name || "");
  const [classification, setClassification] = useState<TankClassification>(
    initialData?.classification || "asset",
  );
  const [canPayoff, setCanPayoff] = useState(
    initialData?.can_payoff === 1 || false,
  );
  const [canInvest, setCanInvest] = useState(
    initialData?.can_use_for_investment === 1 || false,
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      id: id.trim(),
      name: name.trim(),
      classification,
      can_payoff: canPayoff ? 1 : 0,
      can_use_for_investment: canInvest ? 1 : 0,
    });
  };

  if (isEdit) {
    return (
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: "8px" }}
        data-testid="tank-type-edit-form"
      >
        <div className="ft-text-faint" style={{ fontSize: "0.7rem" }}>
          ID: {id}
        </div>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="ark-input ark-input--plain"
          required
          aria-label="名稱"
        />
        <div>
          <AppSelect
            aria-label="資產／負債歸類"
            value={classification}
            onChange={(v) => setClassification(v as TankClassification)}
            options={[
              { value: "asset", label: "資產" },
              { value: "liability", label: "負債" },
            ]}
          />
        </div>
        <div className="settings-check-stack">
          <label>
            <input
              type="checkbox"
              checked={canPayoff}
              onChange={(e) => setCanPayoff(e.target.checked)}
            />
            可一鍵結清
          </label>
          <label>
            <input
              type="checkbox"
              checked={canInvest}
              onChange={(e) => setCanInvest(e.target.checked)}
            />
            可作投資出入金帳戶
          </label>
        </div>
        <div className="settings-form-actions">
          <button
            type="button"
            onClick={onCancel}
            className="settings-toolbar-btn cancel"
          >
            取消
          </button>
          <button type="submit" className="settings-toolbar-btn primary">
            ✅ 儲存
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="ft-inline-form-panel"
      data-testid="tank-type-add-form"
    >
      <h4 className="ft-text-accent" style={{ margin: 0, fontSize: "0.9rem" }}>
        新增水箱類型
      </h4>
      {submitError && (
        <p
          className="ft-text-danger"
          style={{ margin: 0, fontSize: "0.75rem" }}
        >
          {submitError}
        </p>
      )}
      <label
        className="ft-text-dim"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "0.75rem",
        }}
      >
        類型 ID（英數，建立後不可改）
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="例如 payroll_account"
          required
          className="ark-input ark-input--plain"
        />
      </label>
      <label
        className="ft-text-dim"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "0.75rem",
        }}
      >
        顯示名稱
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="ark-input ark-input--plain"
        />
      </label>
      <div
        className="ft-text-dim"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          fontSize: "0.75rem",
        }}
      >
        <span>資產／負債歸類</span>
        <AppSelect
          aria-label="資產／負債歸類"
          value={classification}
          onChange={(v) => setClassification(v as TankClassification)}
          options={[
            { value: "asset", label: "資產" },
            { value: "liability", label: "負債" },
          ]}
        />
      </div>
      <div className="settings-check-stack">
        <label>
          <input
            type="checkbox"
            checked={canPayoff}
            onChange={(e) => setCanPayoff(e.target.checked)}
          />
          可一鍵結清
        </label>
        <label>
          <input
            type="checkbox"
            checked={canInvest}
            onChange={(e) => setCanInvest(e.target.checked)}
          />
          可作投資出入金帳戶
        </label>
      </div>
      <div className="settings-form-actions">
        <button
          type="button"
          onClick={onCancel}
          className="settings-toolbar-btn cancel"
        >
          取消
        </button>
        <button type="submit" className="settings-toolbar-btn primary">
          新增
        </button>
      </div>
    </form>
  );
}
