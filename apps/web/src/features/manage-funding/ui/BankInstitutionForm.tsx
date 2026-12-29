import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation("tanks");
  return (
    <form
      onSubmit={onSubmit}
      className="ft-inline-form-panel"
      data-testid="funding-form-bank"
    >
      <strong style={{ fontSize: "0.9rem" }}>
        {editingBankId
          ? t("funding.bankFormEdit")
          : t("funding.bankFormCreate")}
      </strong>
      <input
        className="ark-input"
        placeholder={t("funding.bankNamePlaceholder")}
        value={bankName}
        onChange={(e) => onNameChange(e.target.value)}
        aria-label={t("funding.bankNamePlaceholder")}
      />
      <input
        className="ark-input"
        placeholder={t("funding.bankStatementPlaceholder")}
        inputMode="numeric"
        value={statementDay}
        onChange={(e) => onStatementDayChange(e.target.value)}
        aria-label={t("funding.bankStatementAria")}
      />
      <div className="funding-form-actions">
        <button type="submit" className="settings-toolbar-btn primary">
          {editingBankId
            ? t("funding.bankSaveBtn")
            : t("funding.bankCreateBtn")}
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
