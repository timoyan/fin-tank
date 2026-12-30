import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";

export type RecentCashDisplay = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id?: string | null;
  category_name?: string | null;
  source_funding_id?: string | null;
  funding_name?: string | null;
  description?: string | null;
  kind?: string | null;
};

export function RecentTxList({
  items,
  categoryName,
  emptyText,
}: {
  items: RecentCashDisplay[];
  categoryName: Map<string, string>;
  emptyText: string;
}) {
  const { t } = useTranslation("dashboard");
  if (items.length === 0) {
    return (
      <p
        style={{
          margin: 0,
          fontSize: "0.85rem",
          color: "var(--ft-text-faint)",
        }}
      >
        {emptyText}
      </p>
    );
  }
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {items.map((tx) => {
        const cat =
          (tx.category_name || "").trim() ||
          categoryName.get(tx.category_id || "") ||
          t("fallback.uncategorized");
        const note = (tx.description || "").trim();
        return (
          <li
            key={tx.id}
            style={{
              padding: "8px 0",
              borderBottom: "1px solid var(--ft-border-subtle)",
              fontSize: "0.85rem",
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              alignItems: "center",
            }}
          >
            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                minWidth: 0,
                flex: 1,
              }}
            >
              <span style={{ color: "var(--ft-text-faint)", flexShrink: 0 }}>
                {tx.date}
              </span>
              <span
                style={{
                  fontSize: "0.7rem",
                  padding: "1px 6px",
                  borderRadius: "4px",
                  background: "var(--ft-accent-soft)",
                  color: "var(--ft-accent)",
                  flexShrink: 0,
                  maxWidth: "40%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={cat}
              >
                {cat}
              </span>
              {note ? (
                <span
                  style={{
                    color: "var(--ft-text-dim)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    minWidth: 0,
                  }}
                >
                  {note}
                </span>
              ) : null}
            </span>
            <span
              style={{
                flexShrink: 0,
                color:
                  tx.amount >= 0
                    ? "var(--ft-success)"
                    : "var(--ft-danger-text)",
              }}
            >
              {formatMoney(tx.amount, tx.currency, { signed: true })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
