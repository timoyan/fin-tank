import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("tanks");
  const isEdit = !!initialData;
  const classOptions = [
    { value: "asset", label: t("tankTypes.asset") },
    { value: "liability", label: t("tankTypes.liability") },
  ];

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
          aria-label={t("tankTypes.formNameAria")}
        />
        <div>
          <AppSelect
            aria-label={t("tankTypes.formClassLabel")}
            value={classification}
            onChange={(v) => setClassification(v as TankClassification)}
            options={classOptions}
          />
        </div>
        <div className="settings-check-stack">
          <label>
            <input
              type="checkbox"
              checked={canPayoff}
              onChange={(e) => setCanPayoff(e.target.checked)}
            />
            {t("tankTypes.formCanPayoff")}
          </label>
          <label>
            <input
              type="checkbox"
              checked={canInvest}
              onChange={(e) => setCanInvest(e.target.checked)}
            />
            {t("tankTypes.formCanInvest")}
          </label>
        </div>
        <div className="settings-form-actions">
          <button
            type="button"
            onClick={onCancel}
            className="settings-toolbar-btn cancel"
          >
            {t("tankTypes.cancel")}
          </button>
          <button type="submit" className="settings-toolbar-btn primary">
            {t("tankTypes.save")}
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
        {t("tankTypes.formAddTitle")}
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
        {t("tankTypes.formIdLabel")}
        <input
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder={t("tankTypes.formIdPlaceholder")}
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
        {t("tankTypes.formNameLabel")}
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
        <span>{t("tankTypes.formClassLabel")}</span>
        <AppSelect
          aria-label={t("tankTypes.formClassLabel")}
          value={classification}
          onChange={(v) => setClassification(v as TankClassification)}
          options={classOptions}
        />
      </div>
      <div className="settings-check-stack">
        <label>
          <input
            type="checkbox"
            checked={canPayoff}
            onChange={(e) => setCanPayoff(e.target.checked)}
          />
          {t("tankTypes.formCanPayoff")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={canInvest}
            onChange={(e) => setCanInvest(e.target.checked)}
          />
          {t("tankTypes.formCanInvest")}
        </label>
      </div>
      <div className="settings-form-actions">
        <button
          type="button"
          onClick={onCancel}
          className="settings-toolbar-btn cancel"
        >
          {t("tankTypes.cancel")}
        </button>
        <button type="submit" className="settings-toolbar-btn primary">
          {t("tankTypes.add")}
        </button>
      </div>
    </form>
  );
}
