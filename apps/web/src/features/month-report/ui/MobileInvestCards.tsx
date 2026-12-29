import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { formatMonthShortLabel } from "../lib/cashflowChartData";
import type { PersonalInvestMonthRow } from "../lib/personalInvestMonthStats";

export interface MobileInvestCardsProps {
  /** 當前報表年份的 12 個月 key（如 `2026.01` … `2026.12`） */
  months: string[];
  /** 各標的在該年份 12 個月的買賣資料 */
  rows: PersonalInvestMonthRow[];
  /** 各幣別在 12 個月的買入合計映射表 */
  totalsByCurrency?: Record<string, Record<string, number>>;
  /** 各幣別在 12 個月的賣出合計映射表 */
  sellTotalsByCurrency?: Record<string, Record<string, number>>;
  /** 各幣別在 12 個月的淨投入合計映射表 */
  netTotalsByCurrency?: Record<string, Record<string, number>>;
  /** 預設選中月份（若無傳入則預設選中當前月份或列表中最後一個月份） */
  initialMonth?: string;
}

function formatSignedMoney(val: number, currency: string): string {
  if (val < 0) return `-${formatMoney(Math.abs(val), currency)}`;
  return formatMoney(val, currency);
}

export default function MobileInvestCards({
  months,
  rows,
  totalsByCurrency,
  sellTotalsByCurrency,
  netTotalsByCurrency,
  initialMonth,
}: MobileInvestCardsProps) {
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

  // 是否顯示買賣皆為 0 的標的（預設隱藏）
  const [showZeroAmount, setShowZeroAmount] = useState(false);

  // 計算當月各幣別買入／賣出／淨投入合計與標的明細
  const { currencyTotals, displayItems } = useMemo(() => {
    const currencies = Array.from(
      new Set([
        ...Object.keys(totalsByCurrency || {}),
        ...Object.keys(sellTotalsByCurrency || {}),
        ...Object.keys(netTotalsByCurrency || {}),
      ]),
    );
    const totals: Array<{
      currency: string;
      buy: number;
      sell: number;
      net: number;
    }> = [];
    for (const currency of currencies) {
      const buy = totalsByCurrency?.[currency]?.[activeMonth] || 0;
      const sell = sellTotalsByCurrency?.[currency]?.[activeMonth] || 0;
      const netRaw = netTotalsByCurrency?.[currency];
      const net =
        netRaw && activeMonth in netRaw ? netRaw[activeMonth] : buy - sell;
      totals.push({ currency, buy, sell, net });
    }

    const allItems = rows.map((row) => {
      const buy = row.monthSpend[activeMonth] || 0;
      const sell = row.monthSell?.[activeMonth] || 0;
      const net =
        row.monthNet && activeMonth in row.monthNet
          ? row.monthNet[activeMonth]
          : buy - sell;
      const hasActivity = buy > 0 || sell > 0 || net !== 0;
      return {
        instrumentId: row.instrumentId,
        label: row.label,
        buy,
        sell,
        net,
        hasActivity,
      };
    });

    const filtered = showZeroAmount
      ? allItems
      : allItems.filter((item) => item.hasActivity);

    return {
      currencyTotals: totals,
      displayItems: filtered,
    };
  }, [
    activeMonth,
    rows,
    totalsByCurrency,
    sellTotalsByCurrency,
    netTotalsByCurrency,
    showZeroAmount,
  ]);

  return (
    <div
      data-testid="mobile-invest-cards"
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

      {/* 當月投資總覽摘要卡片 */}
      <div
        className="glass-panel"
        data-testid="invest-summary-card"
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
            {t("invest.mobileTitle")}
          </span>
        </div>

        {currencyTotals.length === 0 ? (
          <div
            data-testid="invest-summary-total-TWD"
            style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: "var(--ft-text-faint)",
            }}
          >
            NT$ 0
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            {currencyTotals.map((ct) => (
              <div
                key={ct.currency}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.35rem",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      color: "var(--ft-text-secondary)",
                    }}
                  >
                    {t("invest.netInvest", { currency: ct.currency })}
                  </span>
                  <span
                    data-testid={`invest-summary-net-${ct.currency}`}
                    style={{
                      fontSize: "1.2rem",
                      fontWeight: 800,
                      fontVariantNumeric: "tabular-nums",
                      color:
                        ct.net > 0
                          ? "var(--ft-danger-rose)"
                          : ct.net < 0
                            ? "var(--ft-success)"
                            : "var(--ft-text-faint)",
                    }}
                  >
                    {formatSignedMoney(ct.net, ct.currency)}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "0.78rem",
                    color: "var(--ft-text-muted)",
                  }}
                >
                  <span>
                    {t("invest.totalBuy", { currency: ct.currency })}：
                    <strong
                      data-testid={`invest-summary-total-${ct.currency}`}
                      style={{
                        color:
                          ct.buy > 0
                            ? "var(--ft-danger-rose)"
                            : "var(--ft-text-faint)",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {formatMoney(ct.buy, ct.currency)}
                    </strong>
                  </span>
                  <span>
                    {t("invest.totalSell", { currency: ct.currency })}：
                    <strong
                      data-testid={`invest-summary-sell-${ct.currency}`}
                      style={{
                        color:
                          ct.sell > 0
                            ? "var(--ft-success)"
                            : "var(--ft-text-faint)",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {formatMoney(ct.sell, ct.currency)}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 標的明細卡片列表 */}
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
            {t("invest.mobileDetails")}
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
            {t("invest.mobileEmpty")}
          </div>
        ) : (
          displayItems.map((item) => {
            let detailText: string | null = null;
            if (item.buy > 0 && item.sell > 0) {
              detailText = t("invest.buySellPair", {
                buy: formatMoney(item.buy, "TWD"),
                sell: formatMoney(item.sell, "TWD"),
              });
            } else if (item.sell > 0) {
              detailText = t("invest.sellShort", {
                amount: formatMoney(item.sell, "TWD"),
              });
            } else if (item.buy > 0) {
              detailText = t("invest.buyShort", {
                amount: formatMoney(item.buy, "TWD"),
              });
            }

            return (
              <div
                key={item.instrumentId}
                className="glass-panel"
                data-testid={`invest-item-card-${item.instrumentId}`}
                style={{
                  padding: "0.85rem 1rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  border: "1px solid var(--ft-border)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.95rem",
                      fontWeight: 700,
                      color: "var(--ft-text)",
                    }}
                  >
                    {item.label}
                  </span>
                  {detailText ? (
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--ft-text-muted)",
                      }}
                    >
                      {detailText}
                    </span>
                  ) : null}
                </div>

                <span
                  style={{
                    fontSize: "1rem",
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                    color: !item.hasActivity
                      ? "var(--ft-text-faint)"
                      : item.net > 0
                        ? "var(--ft-danger-rose)"
                        : item.net < 0
                          ? "var(--ft-success)"
                          : "var(--ft-text-muted)",
                  }}
                >
                  {!item.hasActivity ? "-" : formatSignedMoney(item.net, "TWD")}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
