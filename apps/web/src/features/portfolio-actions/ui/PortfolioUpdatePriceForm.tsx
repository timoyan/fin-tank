import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Field } from "./PersonalPortfolioField";
import { btnGhost, btnPrimary, inputStyle } from "./personalPortfolioStyles";

export interface PortfolioUpdatePriceFormProps {
  initialPrice: string;
  onSubmit: (price: string) => void;
  onCancel: () => void;
}

export function PortfolioUpdatePriceForm({
  initialPrice,
  onSubmit,
  onCancel,
}: PortfolioUpdatePriceFormProps) {
  const { t } = useTranslation("portfolio");
  const [price, setPrice] = useState(initialPrice);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(price);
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
        {t("dialogs.priceTitle")}
      </h3>

      <Field label={t("forms.price")}>
        <input
          type="number"
          step="any"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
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
