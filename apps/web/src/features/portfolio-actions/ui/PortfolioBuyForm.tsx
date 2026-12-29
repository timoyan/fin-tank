import { useState } from "react";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import {
  normalizePortfolioAssetClass,
  portfolioAssetClassLabel,
} from "@/shared/model/finance/portfolioBooks";
import type { Instrument, PositionView } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioBuyFormProps {
  instruments: Instrument[];
  activeView: PositionView | null;
  initialInstrumentId?: string | null;
  assetFilter: string;
  cashTankOpts: { value: string; label: string }[];
  defaultCashTankId: string;
  onSubmit: (values: {
    instrumentId: string;
    cashTankId: string;
    qty: string;
    amount: string;
  }) => void;
  onCancel: () => void;
}

export function PortfolioBuyForm({
  instruments,
  activeView,
  initialInstrumentId,
  assetFilter,
  cashTankOpts,
  defaultCashTankId,
  onSubmit,
  onCancel,
}: PortfolioBuyFormProps) {
  const [instrumentId, setInstrumentId] = useState(
    activeView?.instrument_id ||
      initialInstrumentId ||
      instruments.find((i) => i.is_deleted !== 1)?.id ||
      "",
  );
  const [cashTankId, setCashTankId] = useState(defaultCashTankId);
  const [qty, setQty] = useState("");
  const [amount, setAmount] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ instrumentId, cashTankId, qty, amount });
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
        買入
      </h3>

      {!activeView ? (
        <Field label="標的">
          <AppSelect
            value={instrumentId}
            onChange={setInstrumentId}
            placeholder="請選擇"
            required
            options={instruments
              .filter((i) => i.is_deleted !== 1)
              .filter(
                (i) =>
                  assetFilter === "all" ||
                  normalizePortfolioAssetClass(i.asset_class) === assetFilter,
              )
              .map((i) => ({
                value: i.id,
                label: `${portfolioAssetClassLabel(normalizePortfolioAssetClass(i.asset_class))} · ${formatInstrumentLabel(i)}`,
              }))}
          />
        </Field>
      ) : (
        <p
          style={{
            margin: 0,
            fontSize: "0.85rem",
            color: "var(--ft-text-dim)",
          }}
        >
          {formatInstrumentLabel(activeView.instrument)}
        </p>
      )}
      <Field label="扣款水箱">
        <AppSelect
          value={cashTankId}
          onChange={setCashTankId}
          required
          options={cashTankOpts}
        />
      </Field>
      <Field label="數量">
        <input
          type="number"
          step="any"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label="成交金額（含水費／手續）">
        <input
          type="number"
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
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
