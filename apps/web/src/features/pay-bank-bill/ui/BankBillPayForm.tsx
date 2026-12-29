import type React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import { newId } from "@/shared/lib/newId";
import type {
  Bank,
  BankBillPayment,
  FundingLocation,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { MonthField } from "@/shared/ui/MonthField";

export type BankBillPayFormProps = {
  bankId: string;
  bankName: string;
  fundingLocations: FundingLocation[];
  banks: Bank[];
  onSubmit: (
    payment: Omit<BankBillPayment, "updated_at" | "paid_at" | "is_deleted">,
  ) => void;
  onCancel: () => void;
};

function getLastMonthYYYYMM() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 7);
}

export function BankBillPayForm({
  bankId,
  bankName,
  fundingLocations,
  banks,
  onSubmit,
  onCancel,
}: BankBillPayFormProps) {
  const { t } = useTranslation("tanks");
  const [yearMonth, setYearMonth] = useState(getLastMonthYYYYMM());
  const [amountStr, setAmountStr] = useState("");
  const [debitFundingId, setDebitFundingId] = useState<string>("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearMonth || !amountStr || !debitFundingId) return;

    const amount = Number.parseFloat(amountStr);
    if (Number.isNaN(amount) || amount <= 0) return;

    onSubmit({
      id: newId("bpay"),
      user_id: "",
      bank_id: bankId,
      bill_year_month: yearMonth,
      amount,
      currency: "TWD",
      debit_funding_id: debitFundingId,
    });
  };

  const fundingOptions = fundingLocations.map((f) => {
    const bank = f.bank_id ? banks.find((b) => b.id === f.bank_id) : null;
    const displayName = bank ? `${bank.name} ${f.name}` : f.name;
    return {
      value: f.id,
      label: t("billPay.sourceOption", {
        name: displayName,
        balance: formatNumber(f.balance),
      }),
    };
  });

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
    >
      <h2
        style={{
          fontSize: "1.25rem",
          margin: 0,
          fontWeight: 600,
          color: "var(--ft-text)",
        }}
      >
        {t("billPay.title", { bank: bankName })}
      </h2>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
        <label
          htmlFor="yearMonth"
          style={{ fontSize: "0.85rem", color: "var(--ft-text-muted)" }}
        >
          {t("billPay.yearMonth")}
        </label>
        <MonthField
          id="yearMonth"
          value={yearMonth}
          onChange={setYearMonth}
          required
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
        <label
          htmlFor="amount"
          style={{ fontSize: "0.85rem", color: "var(--ft-text-muted)" }}
        >
          {t("billPay.amountLabel")}
        </label>
        <input
          id="amount"
          type="number"
          min="1"
          step="any"
          value={amountStr}
          onChange={(e) => setAmountStr(e.target.value)}
          className="ark-input"
          placeholder={t("billPay.amountPlaceholder")}
          required
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
        <span style={{ fontSize: "0.85rem", color: "var(--ft-text-muted)" }}>
          {t("billPay.sourceLabel")}
        </span>
        <AppSelect
          aria-label={t("billPay.sourceLabel")}
          value={debitFundingId}
          onChange={(val: string) => setDebitFundingId(val)}
          options={fundingOptions}
          placeholder={t("billPay.sourcePlaceholder")}
        />
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: "0.75rem",
          marginTop: "1rem",
        }}
      >
        <button
          type="button"
          className="ft-btn ft-btn-ghost"
          onClick={onCancel}
        >
          {t("billPay.cancel")}
        </button>
        <button
          type="submit"
          className="ft-btn ft-btn-primary"
          disabled={!yearMonth || !amountStr || !debitFundingId}
        >
          {t("billPay.submit")}
        </button>
      </div>
    </form>
  );
}
