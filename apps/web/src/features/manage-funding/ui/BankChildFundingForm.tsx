import type { FormEvent } from "react";
import type { FundingKind } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";

const CURRENCY_OPTIONS = [
  { value: "TWD", label: "TWD" },
  { value: "USD", label: "USD" },
  { value: "JPY", label: "JPY" },
  { value: "EUR", label: "EUR" },
  { value: "CAD", label: "CAD" },
];

const KIND_OPTIONS = [
  { value: "bank_account", label: "帳號" },
  { value: "credit_card", label: "信用卡" },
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
        placeholder="選擇銀行"
        required
        disabled={isEditingChild}
        aria-label="選擇銀行"
        options={[{ value: "", label: "選擇銀行" }, ...bankOptions]}
      />
      <AppSelect
        value={childKind}
        onChange={(v) => onKindChange(v as FundingKind)}
        disabled={isEditingChild}
        aria-label="帳號類型"
        options={KIND_OPTIONS}
      />
      <input
        className="ark-input"
        placeholder="名稱"
        value={childName}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label="帳號或信用卡名稱"
      />
      <AppSelect
        value={childCurrency}
        onChange={onCurrencyChange}
        disabled={isEditingChild}
        aria-label="幣別"
        options={CURRENCY_OPTIONS}
      />
      {childKind === "credit_card" && (
        <input
          className="ark-input"
          placeholder="卡號末四碼（選填）"
          value={childLast4}
          onChange={(e) => onLast4Change(e.target.value)}
          aria-label="卡號末四碼"
        />
      )}
      <div className="funding-form-actions">
        <button
          type="submit"
          className="settings-toolbar-btn primary"
          disabled={bankOptions.length === 0}
        >
          {isEditingChild ? "儲存" : "新增"}
        </button>
        <button
          type="button"
          className="settings-toolbar-btn cancel"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  );
}
