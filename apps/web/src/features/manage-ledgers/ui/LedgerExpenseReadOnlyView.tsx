import { receiptImageAlt } from "@/shared/ledger/receiptHelpers";
import type { LedgerReceiptMeta } from "@/shared/model/finance/types";
import { receiptImageUrl } from "../api/receiptApi";

export type LedgerExpenseReadOnlyViewProps = {
  isIncome: boolean;
  onCancelEdit?: () => void;
  date: string;
  catName: string;
  amountTwd: string;
  feeTwd: string;
  amountForeign: string;
  foreignCurrency: string;
  desc: string;
  receipts: LedgerReceiptMeta[];
  receiptError: string | null;
  ledgerId: string;
  expenseId: string;
};

/** 唯讀檢視（已結算／viewer）：摘要＋收據預覽 */
export function LedgerExpenseReadOnlyView({
  isIncome,
  onCancelEdit,
  date,
  catName,
  amountTwd,
  feeTwd,
  amountForeign,
  foreignCurrency,
  desc,
  receipts,
  receiptError,
  ledgerId,
  expenseId,
}: LedgerExpenseReadOnlyViewProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        padding: "12px",
        borderRadius: "8px",
        border: "1px solid var(--ft-border-muted)",
        background: "var(--ft-glass-bg)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <div
          style={{
            fontWeight: 600,
            fontSize: "0.85rem",
            color: "var(--ft-text-dim)",
          }}
        >
          {isIncome ? "查看收入" : "查看支出"}（唯讀）
        </div>
        {onCancelEdit ? (
          <button
            type="button"
            onClick={onCancelEdit}
            style={{
              background: "transparent",
              border: "1px solid var(--ft-border-muted)",
              color: "var(--ft-text-muted)",
              borderRadius: "4px",
              padding: "2px 8px",
              fontSize: "0.7rem",
              cursor: "pointer",
            }}
          >
            關閉
          </button>
        ) : null}
      </div>
      <div
        style={{
          fontSize: "0.8rem",
          color: "var(--ft-text-secondary)",
          lineHeight: 1.5,
        }}
      >
        <div>
          {date} · {catName}
        </div>
        <div>
          台幣 {amountTwd || "0"}
          {feeTwd ? ` · 手續費 ${feeTwd}` : ""}
          {amountForeign ? ` · ${foreignCurrency} ${amountForeign}` : ""}
        </div>
        {desc ? (
          <div style={{ color: "var(--ft-text-muted)" }}>{desc}</div>
        ) : null}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          padding: "8px",
          borderRadius: "6px",
          border: "1px dashed var(--ft-border-muted)",
        }}
      >
        <span
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-dim)",
            fontWeight: 600,
          }}
        >
          收據（{receipts.length}）
        </span>
        {receipts.length === 0 ? (
          <span style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
            沒有收據圖片
          </span>
        ) : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {receipts.map((r, index) => {
              const src = receiptImageUrl(ledgerId, expenseId, r.id);
              const detail = [date, catName, desc]
                .map((part) => part.trim())
                .filter(Boolean)
                .join(" ");
              return (
                <div
                  key={r.id}
                  style={{
                    width: 96,
                    height: 96,
                    borderRadius: 6,
                    overflow: "hidden",
                    background: "var(--ft-overlay-scrim)",
                    border: "1px solid var(--ft-border)",
                  }}
                >
                  <a
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    title="開新分頁預覽"
                  >
                    <img
                      src={src}
                      alt={receiptImageAlt(index, receipts.length, detail)}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  </a>
                </div>
              );
            })}
          </div>
        )}
        {receiptError ? (
          <div style={{ fontSize: "0.7rem", color: "var(--ft-danger-text)" }}>
            {receiptError}
          </div>
        ) : null}
      </div>
    </div>
  );
}
