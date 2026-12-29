import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { CategoryItem, Transaction } from "@/shared/model/finance/types";

export type TransactionRelatedListProps = {
  filteredTxs: Transaction[];
  categories: CategoryItem[];
  editingTxId: string | null;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  hideRelatedList: boolean;
  isEditing: boolean;
};

/** 本月同科目明細列表，或隱藏列表時的刪除按鈕 */
export function TransactionRelatedList({
  filteredTxs,
  categories,
  editingTxId,
  onEdit,
  onDelete,
  hideRelatedList,
  isEditing,
}: TransactionRelatedListProps) {
  const { t } = useTranslation("ledger");
  if (!hideRelatedList) {
    return (
      <div style={{ flex: 1, overflowY: "auto", padding: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          {filteredTxs.length === 0 ? (
            <div
              style={{
                color: "var(--ft-text-faint)",
                textAlign: "center",
                padding: "2rem 0",
                fontSize: "0.9rem",
              }}
            >
              {t("related.empty")}
            </div>
          ) : (
            filteredTxs.map((tx) => {
              const isActiveEdit = editingTxId === tx.id;
              return (
                <div
                  key={tx.id}
                  style={{
                    padding: "12px",
                    background: isActiveEdit
                      ? "var(--ft-accent-soft)"
                      : "var(--ft-hover-wash)",
                    borderRadius: "8px",
                    border: isActiveEdit
                      ? "1px solid var(--ft-accent-soft)"
                      : "1px solid var(--ft-hover-wash)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onEdit(tx.id)}
                    title={t("related.clickToEdit")}
                    style={{
                      flex: 1,
                      textAlign: "left",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      color: "inherit",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "0.8rem",
                        color: "var(--ft-text-muted)",
                      }}
                    >
                      {tx.date}
                      {isActiveEdit ? t("related.editing") : ""}
                    </div>
                    <div
                      style={{
                        fontSize: "0.95rem",
                        color: "var(--ft-text-secondary)",
                        marginTop: "4px",
                      }}
                    >
                      {tx.description ||
                        categories?.find((c) => c.id === tx.category_id)
                          ?.name ||
                        t("related.unknown")}
                    </div>
                  </button>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        color:
                          tx.amount > 0
                            ? "var(--ft-success)"
                            : "var(--ft-danger-rose)",
                      }}
                    >
                      {formatMoney(tx.amount, tx.currency, {
                        signed: true,
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => onEdit(tx.id)}
                      title={t("related.edit")}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--ft-accent)",
                        cursor: "pointer",
                        fontSize: "0.85rem",
                      }}
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(tx.id)}
                      title={t("related.delete")}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--ft-danger-text)",
                        cursor: "pointer",
                        fontSize: "0.85rem",
                      }}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (isEditing) {
    return (
      <div style={{ padding: "1rem 1.5rem" }}>
        <button
          type="button"
          onClick={() => {
            if (editingTxId == null) return;
            onDelete(editingTxId);
          }}
          style={{
            width: "100%",
            padding: "10px",
            background: "var(--ft-danger-soft)",
            border: "1px solid var(--ft-danger-text)",
            color: "var(--ft-danger-pale)",
            borderRadius: "6px",
            cursor: "pointer",
            fontWeight: 500,
          }}
        >
          {t("related.deleteThis")}
        </button>
      </div>
    );
  }

  return null;
}
