import { useTranslation } from "react-i18next";
import AppSelect from "@/shared/ui/AppSelect";
import { inputStyle } from "./ledgerExpenseFormHelpers";

export function LedgerExpenseCurrency({
  amountForeign,
  foreignCurrency,
  amountTwd,
  feeTwd,
  rateHint,
  isIncome,
  onForeignAmountChange,
  onForeignCurrencyChange,
  onTwdChange,
  onFeeChange,
}: {
  amountForeign: string;
  foreignCurrency: string;
  amountTwd: string;
  feeTwd: string;
  rateHint: string | null;
  isIncome: boolean;
  onForeignAmountChange: (v: string) => void;
  onForeignCurrencyChange: (v: string) => void;
  onTwdChange: (v: string) => void;
  onFeeChange: (v: string) => void;
}) {
  const { t } = useTranslation("share");
  return (
    <>
      <div style={{ display: "flex", gap: "8px" }}>
        <label
          style={{ flex: 1, fontSize: "0.7rem", color: "var(--ft-text-muted)" }}
        >
          {t("expenseForm.foreignAmount")}
          <input
            type="number"
            step="0.01"
            inputMode="decimal"
            value={amountForeign}
            onChange={(e) => onForeignAmountChange(e.target.value)}
            placeholder="0"
            style={{ ...inputStyle, marginTop: 4 }}
          />
        </label>
        <div
          style={{
            width: "96px",
            fontSize: "0.7rem",
            color: "var(--ft-text-muted)",
          }}
        >
          <span>{t("expenseForm.foreignCurrency")}</span>
          <div style={{ marginTop: 4 }}>
            <AppSelect
              value={foreignCurrency}
              onChange={onForeignCurrencyChange}
              options={[
                { value: "JPY", label: "JPY" },
                { value: "USD", label: "USD" },
                { value: "EUR", label: "EUR" },
                { value: "KRW", label: "KRW" },
                { value: "CNY", label: "CNY" },
                { value: "CAD", label: "CAD" },
              ]}
              aria-label={t("expenseForm.foreignCurrency")}
            />
          </div>
        </div>
      </div>

      <label style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
        {t("expenseForm.twdAmount")}
        <input
          type="number"
          step="0.01"
          inputMode="decimal"
          value={amountTwd}
          onChange={(e) => onTwdChange(e.target.value)}
          placeholder={t("expenseForm.twdPlaceholder")}
          style={{ ...inputStyle, marginTop: 4 }}
        />
        {rateHint ? (
          <span
            style={{
              display: "block",
              marginTop: 4,
              fontSize: "0.65rem",
              color: "var(--ft-accent-text)",
            }}
          >
            {rateHint}
          </span>
        ) : null}
      </label>

      {!isIncome ? (
        <label style={{ fontSize: "0.7rem", color: "var(--ft-text-muted)" }}>
          {t("expenseForm.feeTwd")}
          <input
            type="number"
            step="0.01"
            inputMode="decimal"
            value={feeTwd}
            onChange={(e) => onFeeChange(e.target.value)}
            placeholder="0"
            style={{ ...inputStyle, marginTop: 4 }}
          />
        </label>
      ) : null}
    </>
  );
}
