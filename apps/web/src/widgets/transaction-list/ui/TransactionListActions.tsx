export type TransactionListActionsProps = {
  onAdd: () => void;
  onOpenReport: () => void;
};

/** 流水頁頂部：記帳／統計 */
export function TransactionListActions({
  onAdd,
  onOpenReport,
}: TransactionListActionsProps) {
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
        記帳
      </button>

      <button
        type="button"
        className="settings-toolbar-btn primary"
        onClick={onOpenReport}
      >
        統計
      </button>
    </div>
  );
}
