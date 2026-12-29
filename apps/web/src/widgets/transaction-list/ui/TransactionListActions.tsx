import { useTranslation } from "react-i18next";

export type TransactionListActionsProps = {
  onAdd: () => void;
  onOpenReport: () => void;
};

/** 流水頁頂部：記帳／統計 */
export function TransactionListActions({
  onAdd,
  onOpenReport,
}: TransactionListActionsProps) {
  const { t } = useTranslation("ledger");
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "8px",
        alignItems: "center",
      }}
    >
      <button
        type="button"
        className="settings-toolbar-btn primary"
        onClick={onAdd}
      >
        {t("actions.add")}
      </button>

      <button
        type="button"
        className="settings-toolbar-btn primary"
        onClick={onOpenReport}
      >
        {t("actions.report")}
      </button>
    </div>
  );
}
