import type { FormEvent } from "react";

export function BankInstitutionForm({
  editingBankId,
  bankName,
  statementDay,
  onNameChange,
  onStatementDayChange,
  onSubmit,
  onCancel,
}: {
  editingBankId: string | null;
  bankName: string;
  statementDay: string;
  onNameChange: (v: string) => void;
  onStatementDayChange: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="ft-inline-form-panel"
      data-testid="funding-form-bank"
    >
      <strong style={{ fontSize: "0.9rem" }}>
        {editingBankId ? "編輯銀行" : "新增銀行"}
      </strong>
      <input
        className="ark-input"
        placeholder="銀行名稱"
        value={bankName}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label="銀行名稱"
      />
      <input
        className="ark-input"
        placeholder="大概出帳日（選填 1–31）"
        inputMode="numeric"
        value={statementDay}
        onChange={(e) => onStatementDayChange(e.target.value)}
        aria-label="大概出帳日"
      />
      <div className="funding-form-actions">
        <button type="submit" className="settings-toolbar-btn primary">
          {editingBankId ? "儲存銀行" : "建立銀行"}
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
