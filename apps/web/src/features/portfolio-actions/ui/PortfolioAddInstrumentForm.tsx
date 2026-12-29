import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import type { PortfolioAssetClass } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioAddInstrumentFormProps {
  onSubmit: (values: {
    symbol: string;
    name: string;
    currency: "TWD" | "USD";
    assetClass: PortfolioAssetClass;
    price: string;
  }) => void;
  onCancel: () => void;
}

export function PortfolioAddInstrumentForm({
  onSubmit,
  onCancel,
}: PortfolioAddInstrumentFormProps) {
  const { t } = useTranslation("portfolio");
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<"TWD" | "USD">("TWD");
  const [assetClass, setAssetClass] = useState<PortfolioAssetClass>("stock");
  const [price, setPrice] = useState("");

  const assetClassOptions = useMemo(
    () => [
      { value: "stock", label: t("assetClasses.stock") },
      { value: "etf", label: t("assetClasses.etf") },
      { value: "fund", label: t("assetClasses.fund") },
    ],
    [t],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ symbol, name, currency, assetClass, price });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-panel"
      style={{
        padding: "1.25rem",
        maxWidth: 400,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <h3
        style={{ margin: 0, color: "var(--ft-accent-pale)", fontSize: "1rem" }}
      >
        {t("dialogs.addTitle")}
      </h3>

      <Field label={t("forms.symbol")}>
        <input
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label={t("forms.name")}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label={t("forms.category")}>
        <AppSelect
          value={assetClass}
          onChange={(v) => setAssetClass(normalizePortfolioAssetClass(v))}
          options={assetClassOptions}
        />
      </Field>
      <Field label={t("forms.currency")}>
        <AppSelect
          value={currency}
          onChange={(v) => setCurrency(v as "TWD" | "USD")}
          options={[
            { value: "TWD", label: "TWD" },
            { value: "USD", label: "USD" },
          ]}
        />
      </Field>
      <Field label={t("forms.initialPrice")}>
        <input
          type="number"
          step="any"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          style={inputStyle}
        />
      </Field>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <button type="button" style={btnGhost} onClick={onCancel}>
          {t("actions.cancel")}
        </button>
        <button type="submit" style={btnPrimary}>
          {t("actions.confirm")}
        </button>
      </div>
    </form>
  );
}
