import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { calcBillPaymentMonthSummary } from "@/shared/model/finance/billPaymentStats";
import type { Bank, BankBillPayment } from "@/shared/model/finance/types";
import { formatMonthShortLabel } from "../lib/cashflowChartData";

export interface MobileBankCardsProps {
  /** 當前報表年份的 12 個月 key（如 `2026.01` … `2026.12`） */
  months: string[];
  /** 銀行繳費資料清單 */
  bankBillPayments: BankBillPayment[];
  /** 銀行實體清單 */
  banks: Bank[];
  /** 預設選中月份（若無傳入則預設選中當前月份或列表中最後一個月份） */
  initialMonth?: string;
}

export default function MobileBankCards({
  months,
  bankBillPayments,
  banks,
  initialMonth,
}: MobileBankCardsProps) {
  const { t } = useTranslation("report");
  // 決定初始選中月份
  const defaultSelectedMonth = useMemo(() => {
    if (initialMonth && months.includes(initialMonth)) {
      return initialMonth;
    }
    const now = new Date();
    const currentKey = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}`;
    if (months.includes(currentKey)) {
      return currentKey;
    }
    return months[months.length - 1] || `${new Date().getFullYear()}.01`;
  }, [months, initialMonth]);

  const [selectedMonth, setSelectedMonth] =
    useState<string>(defaultSelectedMonth);

  // 若 months 隨年份切換而變更，自動對齊
  const activeMonth = months.includes(selectedMonth)
    ? selectedMonth
    : months[0] || defaultSelectedMonth;

  // 選中月份按鈕的 Ref，用於切換月份時自動平滑滾動到可視區域中央
  const activeTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeMonth && activeTabRef.current) {
      activeTabRef.current.scrollIntoView?.({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [activeMonth]);

  // 是否顯示繳費為 0 的銀行（預設隱藏）
  const [showZeroAmount, setShowZeroAmount] = useState(false);

  // 計算當月銀行繳費摘要與各銀行明細
  const { grandTotal, displayItems } = useMemo(() => {
    const yearMonth = activeMonth.replace(".", "-");
    const summary = calcBillPaymentMonthSummary(
      bankBillPayments,
      banks,
      yearMonth,
    );

    // 取得所有未刪除銀行
    const validBanks = banks.filter((b) => b.is_deleted !== 1);

    const allItems = validBanks.map((b) => {
      const row = summary.rows.find((r) => r.bank_id === b.id);
      return {
        bankId: b.id,
        bankName: b.name,
        amount: row ? row.total_twd : 0,
      };
    });

    const filtered = showZeroAmount
      ? allItems
      : allItems.filter((item) => item.amount > 0);

    return {
      grandTotal: summary.grand_total,
      displayItems: filtered,
    };
  }, [activeMonth, bankBillPayments, banks, showZeroAmount]);

  return (
    <div
      data-testid="mobile-bank-cards"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        width: "100%",
      }}
    >
      {/* 快速月份橫向滑動列 */}
      <div
        style={{
          display: "flex",
          gap: "6px",
          overflowX: "auto",
          paddingBottom: "4px",
          paddingLeft: "2px",
          paddingRight: "2px",
          scrollbarWidth: "none",
          WebkitOverflowScrolling: "touch",
          scrollBehavior: "smooth",
        }}
      >
        {months.map((m) => {
          const isSelected = m === activeMonth;
          return (
            <button
              key={m}
              ref={isSelected ? activeTabRef : null}
              type="button"
              onClick={() => setSelectedMonth(m)}
              style={{
                flexShrink: 0,
                minHeight: "36px",
                padding: "6px 12px",
                borderRadius: "16px",
                fontSize: "0.8rem",
                fontWeight: isSelected ? 700 : 500,
                backgroundColor: isSelected
                  ? "var(--ft-accent-soft)"
                  : "var(--ft-surface)",
                color: isSelected
                  ? "var(--ft-accent-text)"
                  : "var(--ft-text-muted)",
                border: isSelected
                  ? "1px solid var(--ft-accent-border)"
                  : "1px solid var(--ft-border)",
                cursor: "pointer",
                transition: "all 0.15s ease",
                scrollMargin: "0 16px",
              }}
            >
              {formatMonthShortLabel(m)}
            </button>
          );
        })}
      </div>

      {/* 當月銀行繳費總覽摘要卡片 */}
      <div
        className="glass-panel"
        data-testid="bank-summary-card"
        style={{
          padding: "1.25rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid var(--ft-glass-border)",
            paddingBottom: "0.75rem",
          }}
        >
          <span style={{ fontSize: "0.85rem", color: "var(--ft-text-faint)" }}>
            {t("bank.mobileTotal")}
          </span>
          <span
            data-testid="bank-summary-total"
            style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color:
                grandTotal > 0 ? "var(--ft-accent)" : "var(--ft-text-faint)",
            }}
          >
            {formatMoney(grandTotal, "TWD")}
          </span>
        </div>
      </div>

      {/* 銀行明細卡片列表 */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0 4px",
          }}
        >
          <span
            style={{
              fontSize: "0.85rem",
              fontWeight: 600,
              color: "var(--ft-text-secondary)",
            }}
          >
            {t("bank.mobileDetails")}
          </span>

          <button
            type="button"
            data-testid="toggle-show-zero"
            onClick={() => setShowZeroAmount((prev) => !prev)}
            className="ft-btn ft-btn--ghost"
            style={{
              minHeight: "32px",
              padding: "4px 8px",
              fontSize: "0.75rem",
              color: showZeroAmount
                ? "var(--ft-accent-text)"
                : "var(--ft-text-muted)",
              background: showZeroAmount
                ? "var(--ft-accent-soft)"
                : "transparent",
              border: showZeroAmount
                ? "1px solid var(--ft-accent-border)"
                : "1px solid var(--ft-border)",
              borderRadius: "6px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {showZeroAmount
              ? t("mobileLedger.showZero")
              : t("mobileLedger.hideZero")}
          </button>
        </div>

        {displayItems.length === 0 ? (
          <div
            className="glass-panel"
            style={{
              padding: "2rem 1rem",
              textAlign: "center",
              color: "var(--ft-text-muted)",
              fontSize: "0.85rem",
            }}
          >
            {t("bank.mobileEmpty")}
          </div>
        ) : (
          displayItems.map((item) => (
            <div
              key={item.bankId}
              className="glass-panel"
              data-testid={`bank-item-card-${item.bankId}`}
              style={{
                padding: "0.85rem 1rem",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                border: "1px solid var(--ft-border)",
              }}
            >
              <span
                style={{
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  color: "var(--ft-text)",
                }}
              >
                {item.bankName}
              </span>

              <span
                style={{
                  fontSize: "1rem",
                  fontWeight: 700,
                  fontVariantNumeric: "tabular-nums",
                  color:
                    item.amount > 0
                      ? "var(--ft-accent)"
                      : "var(--ft-text-faint)",
                }}
              >
                {item.amount === 0 ? "-" : formatMoney(item.amount, "TWD")}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
