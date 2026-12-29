import { useState } from "react";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
import type { PortfolioAssetClass } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { Field } from "./PersonalPortfolioField";
import {
  ASSET_CLASS_OPTIONS,
  btnGhost,
  btnPrimary,
  inputStyle,
} from "./personalPortfolioStyles";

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
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<"TWD" | "USD">("TWD");
  const [assetClass, setAssetClass] = useState<PortfolioAssetClass>("stock");
  const [price, setPrice] = useState("");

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
        新增標的
      </h3>

      <Field label="代號">
        <input
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label="名稱">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label="類別">
        <AppSelect
          value={assetClass}
          onChange={(v) => setAssetClass(normalizePortfolioAssetClass(v))}
          options={ASSET_CLASS_OPTIONS}
        />
      </Field>
      <Field label="幣別">
        <AppSelect
          value={currency}
          onChange={(v) => setCurrency(v as "TWD" | "USD")}
          options={[
            { value: "TWD", label: "TWD" },
            { value: "USD", label: "USD" },
          ]}
        />
      </Field>
      <Field label="初始市價（可後改）">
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
          取消
        </button>
        <button type="submit" style={btnPrimary}>
          確定
        </button>
      </div>
    </form>
  );
}
