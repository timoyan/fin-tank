import type React from "react";
import { useTranslation } from "react-i18next";
import { receiptImageAlt } from "@/shared/ledger/receiptHelpers";
import type { LedgerReceiptMeta } from "@/shared/model/finance/types";
import {
  formatReceiptQuota,
  MAX_RECEIPTS_PER_EXPENSE,
  type ReceiptUsage,
  receiptImageUrl,
} from "../api/receiptApi";

export type LedgerExpenseReceiptsSectionProps = {
  receipts: LedgerReceiptMeta[];
  isEditing: boolean;
  receiptBusy: boolean;
  canAddReceipt: boolean;
  receiptUsage: ReceiptUsage | null;
  receiptError: string | null;
  ledgerId: string;
  expenseId: string;
  /** 日期、科目或備註，寫進圖片替代文字。 */
  detail?: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onPickFiles: (files: FileList | null) => void;
  onDelete: (receiptId: string) => void;
};

/** 可編輯收據區：上傳／預覽／刪除／配額 */
export function LedgerExpenseReceiptsSection({
  receipts,
  isEditing,
  receiptBusy,
  canAddReceipt,
  receiptUsage,
  receiptError,
  ledgerId,
  expenseId,
  detail,
  fileInputRef,
  onPickFiles,
  onDelete,
}: LedgerExpenseReceiptsSectionProps) {
  const { t } = useTranslation("share");
  return (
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
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <span
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-dim)",
            fontWeight: 600,
          }}
        >
          {t("receipts.heading", {
            count: receipts.length,
            max: MAX_RECEIPTS_PER_EXPENSE,
          })}
        </span>
        {isEditing ? (
          <button
            type="button"
            disabled={receiptBusy || !canAddReceipt}
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: "4px 8px",
              borderRadius: "6px",
              border: "1px solid var(--ft-glass-border)",
              background: canAddReceipt
                ? "var(--ft-accent-soft)"
                : "transparent",
              color: canAddReceipt
                ? "var(--ft-accent-text)"
                : "var(--ft-text-faint)",
              fontSize: "0.7rem",
              cursor: receiptBusy || !canAddReceipt ? "not-allowed" : "pointer",
            }}
          >
            {receiptBusy ? t("receipts.busy") : t("receipts.addImage")}
          </button>
        ) : (
          <span style={{ fontSize: "0.65rem", color: "var(--ft-text-faint)" }}>
            {t("receipts.saveFirstHint")}
          </span>
        )}
      </div>
      {receiptUsage ? (
        <div style={{ fontSize: "0.65rem", color: "var(--ft-text-faint)" }}>
          {receiptUsage.receipts_enabled === false
            ? t("receipts.uploadsDisabled")
            : t("receipts.monthlyUsage", {
                used: formatReceiptQuota(receiptUsage.used_bytes),
                limit: formatReceiptQuota(receiptUsage.limit_bytes),
                yearMonth: receiptUsage.year_month,
              })}
        </div>
      ) : null}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => onPickFiles(e.target.files)}
      />
      {receipts.length > 0 ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          {receipts.map((r, index) => {
            const src = receiptImageUrl(ledgerId, expenseId, r.id);
            return (
              <div
                key={r.id}
                style={{
                  position: "relative",
                  width: 72,
                  height: 72,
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
                  title={t("receipts.previewTitle")}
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
                {isEditing ? (
                  <button
                    type="button"
                    disabled={receiptBusy}
                    onClick={() => onDelete(r.id)}
                    aria-label={t("receipts.deleteAria")}
                    style={{
                      position: "absolute",
                      top: 2,
                      right: 2,
                      width: 20,
                      height: 20,
                      borderRadius: 4,
                      border: "none",
                      background: "var(--ft-danger-soft)",
                      color: "var(--ft-danger-pale)",
                      fontSize: "0.65rem",
                      cursor: "pointer",
                      lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {!canAddReceipt ? (
        <div style={{ fontSize: "0.65rem", color: "var(--ft-warning)" }}>
          {t("receipts.limitReached", { max: MAX_RECEIPTS_PER_EXPENSE })}
        </div>
      ) : null}
      {receiptError ? (
        <div style={{ fontSize: "0.7rem", color: "var(--ft-danger-text)" }}>
          {receiptError}
        </div>
      ) : null}
    </div>
  );
}
