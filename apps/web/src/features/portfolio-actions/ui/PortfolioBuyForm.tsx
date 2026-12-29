import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import { normalizePortfolioAssetClass } from "@/shared/model/finance/portfolioBooks";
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
  const { t } = useTranslation("portfolio");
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
        {t("dialogs.buyTitle")}
      </h3>

      {!activeView ? (
        <Field label={t("forms.instrument")}>
          <AppSelect
            value={instrumentId}
            onChange={setInstrumentId}
            placeholder={t("forms.selectPlaceholder")}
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
                label: `${t(`assetClasses.${normalizePortfolioAssetClass(i.asset_class)}`)} · ${formatInstrumentLabel(i)}`,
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
      <Field label={t("forms.debitTank")}>
        <AppSelect
          value={cashTankId}
          onChange={setCashTankId}
          required
          options={cashTankOpts}
        />
      </Field>
      <Field label={t("forms.quantity")}>
        <input
          type="number"
          step="any"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label={t("forms.tradeAmountWithFees")}>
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
          {t("actions.cancel")}
        </button>
        <button type="submit" style={btnPrimary}>
          {t("actions.confirm")}
        </button>
      </div>
    </form>
  );
}
