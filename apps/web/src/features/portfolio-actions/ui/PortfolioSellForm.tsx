import { useState } from "react";
import { PersonalCategorySelect } from "@/entities/category";
import { formatInstrumentLabel } from "@/shared/model/finance/portfolio";
import type { PositionView } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioSellFormProps {
  activeView: PositionView;
  cashTankOpts: { value: string; label: string }[];
  defaultCashTankId: string;
  defaultCategoryId: string;
  onSubmit: (values: {
    cashTankId: string;
    qty: string;
    amount: string;
    categoryId: string;
  }) => void;
  onCancel: () => void;
}

export function PortfolioSellForm({
  activeView,
  cashTankOpts,
  defaultCashTankId,
  defaultCategoryId,
  onSubmit,
  onCancel,
}: PortfolioSellFormProps) {
  const [cashTankId, setCashTankId] = useState(defaultCashTankId);
  const [qty, setQty] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState(defaultCategoryId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ cashTankId, qty, amount, categoryId });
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
        賣出
      </h3>

      <p
        style={{
          margin: 0,
          fontSize: "0.85rem",
          color: "var(--ft-text-dim)",
        }}
      >
        {formatInstrumentLabel(activeView.instrument)}（持有{" "}
        {activeView.quantity}）
      </p>
      <Field label="入帳水箱">
        <AppSelect
          value={cashTankId}
          onChange={setCashTankId}
          required
          options={cashTankOpts}
        />
      </Field>
      <Field label="賣出數量">
        <input
          type="number"
          step="any"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label="成交金額">
        <input
          type="number"
          step="any"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          style={inputStyle}
        />
      </Field>
      <Field label="已實現損益科目">
        <PersonalCategorySelect
          mode="payment"
          value={categoryId}
          onChange={setCategoryId}
          required
          aria-label="已實現損益科目"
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
