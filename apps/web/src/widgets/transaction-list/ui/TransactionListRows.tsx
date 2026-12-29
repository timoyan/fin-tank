import { formatMoney } from "@/shared/lib/formatMoney";
import type { Transaction } from "@/shared/model/finance/types";

export function TransactionListRows({
  listedTxs,
  categoryLabels,
  tankName,
  onEdit,
}: {
  listedTxs: Transaction[];
  categoryLabels: {
    nameById: Map<string, string>;
    groupLabelByCatId: Map<string, string>;
  };
  tankName: Map<string, string>;
  onEdit: (txId: string) => void;
}) {
  if (listedTxs.length === 0) {
    return (
      <p
        style={{
          color: "var(--ft-text-faint)",
          textAlign: "center",
          margin: "2rem 0",
          fontSize: "0.85rem",
        }}
      >
        尚無流水。點「記帳」開始。
      </p>
    );
  }

  return (
    <>
      {listedTxs.map((tx) => {
        const isTransfer = tx.dest_funding_id != null;
        const catName =
          categoryLabels.nameById.get(tx.category_id) || "未知科目";
        const groupLabel = categoryLabels.groupLabelByCatId.get(tx.category_id);
        const catLabel = isTransfer
          ? "轉帳"
          : groupLabel
            ? `${groupLabel} · ${catName}`
            : catName;
        const tankLabel =
          tx.dest_funding_id != null
            ? `${tankName.get(tx.source_funding_id) || "?"} → ${tankName.get(tx.dest_funding_id) || "?"}`
            : tankName.get(tx.source_funding_id) || "?";
        return (
          <button
            key={tx.id}
            type="button"
            onClick={() => onEdit(tx.id)}
            className="glass-panel-light"
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "0.75rem 1rem",
              borderRadius: "8px",
              cursor: "pointer",
              border: "1px solid var(--ft-hover-wash)",
              background: "var(--ft-glass-bg)",
              color: "inherit",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "8px",
                marginBottom: "4px",
              }}
            >
              <span
                style={{ fontSize: "0.8rem", color: "var(--ft-text-muted)" }}
              >
                {tx.date}
                <span
                  style={{
                    marginLeft: "8px",
                    fontSize: "0.7rem",
                    padding: "1px 6px",
                    borderRadius: "4px",
                    background: isTransfer
                      ? "var(--ft-accent-soft)"
                      : "var(--ft-accent-soft)",
                    color: isTransfer
                      ? "var(--ft-accent-text)"
                      : "var(--ft-accent)",
                  }}
                >
                  {catLabel}
                </span>
              </span>
              <span
                style={{
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  color: isTransfer
                    ? "var(--ft-text-secondary)"
                    : tx.amount > 0
                      ? "var(--ft-success)"
                      : "var(--ft-danger-rose)",
                }}
              >
                {isTransfer
                  ? formatMoney(Math.abs(tx.amount), tx.currency)
                  : formatMoney(tx.amount, tx.currency, { signed: true })}
              </span>
            </div>
            <div
              style={{
                fontSize: "0.85rem",
                color: "var(--ft-text-secondary)",
                marginBottom: "2px",
              }}
            >
              {tx.description || "（無備註）"}
            </div>
            <div style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}>
              {tankLabel}
            </div>
          </button>
        );
      })}
    </>
  );
}
