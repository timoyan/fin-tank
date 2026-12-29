import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { FundingKind } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";

const CURRENCY_OPTIONS = [
  { value: "TWD", label: "TWD" },
  { value: "USD", label: "USD" },
  { value: "JPY", label: "JPY" },
  { value: "EUR", label: "EUR" },
  { value: "CAD", label: "CAD" },
];

export function BankChildFundingForm({
  title,
  childBankId,
  childKind,
  childName,
  childCurrency,
  childLast4,
  isEditingChild,
  bankOptions,
  onBankChange,
  onKindChange,
  onNameChange,
  onCurrencyChange,
  onLast4Change,
  onSubmit,
  onCancel,
}: {
  title: string;
  childBankId: string;
  childKind: FundingKind;
  childName: string;
  childCurrency: string;
  childLast4: string;
  isEditingChild: boolean;
  bankOptions: { value: string; label: string }[];
  onBankChange: (v: string) => void;
  onKindChange: (v: FundingKind) => void;
  onNameChange: (v: string) => void;
  onCurrencyChange: (v: string) => void;
  onLast4Change: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("tanks");
  const kindOptions = [
    { value: "bank_account", label: t("bankSection.kindAccount") },
    { value: "credit_card", label: t("bankSection.kindCard") },
  ];
  return (
    <form
      onSubmit={onSubmit}
      className="ft-inline-form-panel"
      data-testid="funding-form-child"
    >
      <strong style={{ fontSize: "0.9rem" }}>{title}</strong>
      <AppSelect
        value={childBankId}
        onChange={onBankChange}
        placeholder={t("funding.childSelectBank")}
        required
        disabled={isEditingChild}
        aria-label={t("funding.childSelectBank")}
        options={[
          { value: "", label: t("funding.childSelectBank") },
          ...bankOptions,
        ]}
      />
      <AppSelect
        value={childKind}
        onChange={(v) => onKindChange(v as FundingKind)}
        disabled={isEditingChild}
        aria-label={t("funding.childKindAria")}
        options={kindOptions}
      />
      <input
        className="ark-input"
        placeholder={t("funding.childNamePlaceholder")}
        value={childName}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label={t("funding.childNameAria")}
      />
      <AppSelect
        value={childCurrency}
        onChange={onCurrencyChange}
        disabled={isEditingChild}
        aria-label={t("funding.childCurrencyAria")}
        options={CURRENCY_OPTIONS}
      />
      {childKind === "credit_card" && (
        <input
          className="ark-input"
          placeholder={t("funding.childLast4Placeholder")}
          value={childLast4}
          onChange={(e) => onLast4Change(e.target.value)}
          aria-label={t("funding.childLast4Aria")}
        />
      )}
      <div className="funding-form-actions">
        <button
          type="submit"
          className="settings-toolbar-btn primary"
          disabled={bankOptions.length === 0}
        >
          {isEditingChild ? t("funding.save") : t("funding.add")}
        </button>
        <button
          type="button"
          className="settings-toolbar-btn cancel"
          onClick={onCancel}
        >
          {t("funding.cancel")}
        </button>
      </div>
    </form>
  );
}
