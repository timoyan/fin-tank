import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { CategoryItem } from "@/shared/model/finance/types";
import { formatMonthShortLabel } from "../lib/cashflowChartData";
import { groupMonthTotal } from "../lib/groupMonthTotal";
import { monthReportSummary } from "../lib/monthReportSummary";
import type { DualSavingsContext, GroupConfig } from "../report.types";
import { SavingsBreakdownDetails } from "./SavingsBreakdownDetails";

interface MobileLedgerCardsProps {
  groupsConfig: GroupConfig[];
  /** 當前報表年份的 12 個月 key（如 `2026.01` … `2026.12`） */
  months: string[];
  projections: Record<string, Record<string, number>>;
  categories: CategoryItem[];
  dualSavingsContext?: DualSavingsContext;
  /** 預設選中月份（若無傳入則預設選中當前月份或列表中最後一個月份） */
  initialMonth?: string;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
}

export default function MobileLedgerCards({
  groupsConfig,
  months,
  projections,
  categories,
  dualSavingsContext,
  initialMonth,
  selectedMonth: controlledMonth,
  onSelectMonth,
}: MobileLedgerCardsProps) {
  const { t } = useTranslation("report");
  const [breakdownOpen, setBreakdownOpen] = useState(false);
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

  const [internalSelectedMonth, setInternalSelectedMonth] =
    useState<string>(defaultSelectedMonth);

  const effectiveSelectedMonth =
    controlledMonth !== undefined ? controlledMonth : internalSelectedMonth;

  // 若 months 隨年份切換而變更，自動對齊
  const activeMonth = months.includes(effectiveSelectedMonth)
    ? effectiveSelectedMonth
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

  // 記錄各分群展開/收合狀態
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );

  // 是否顯示金額為 0 的分類與科目（預設隱藏）
  const [showZeroAmount, setShowZeroAmount] = useState(false);

  const toggleGroupExpand = (groupName: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const monthData = projections[activeMonth] || {};

  // 科目 ID 到名稱的速查映射
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      if (c.is_deleted !== 1) {
        map.set(c.id, c.name);
      }
    }
    return map;
  }, [categories]);

  const monthSummary = useMemo(
    () =>
      monthReportSummary(
        groupsConfig,
        monthData,
        dualSavingsContext,
        activeMonth,
      ),
    [groupsConfig, monthData, dualSavingsContext, activeMonth],
  );
  const {
    totalIncome,
    totalExpense,
    netBalance,
    broadSavingsRate,
    liquiditySavingsRate,
    savingsBreakdown,
    investmentPnl,
  } = monthSummary;

  const groupStats = useMemo(() => {
    return groupsConfig.map((group) => {
      const val = groupMonthTotal(group, monthData);
      const isIncomeGroup = val > 0;

      const allSubItems = group.subGroups
        .filter((s) => !s.isSummary)
        .map((s) => ({
          id: s.id,
          name: s.name || categoryNameMap.get(s.id) || s.id,
          amount: monthData[s.id] || 0,
        }));

      const nonZeroSubItems = allSubItems.filter((item) => item.amount !== 0);

      return {
        groupName: group.groupName,
        hideHeader: group.hideHeader,
        total: val,
        absTotal: Math.abs(val),
        isIncome: isIncomeGroup,
        subItems: showZeroAmount ? allSubItems : nonZeroSubItems,
        allSubItems,
      };
    });
  }, [groupsConfig, monthData, categoryNameMap, showZeroAmount]);

  return (
    <div
      data-testid="mobile-ledger-cards"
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
              onClick={() => {
                setInternalSelectedMonth(m);
                onSelectMonth?.(m);
              }}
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

      {/* 當月總覽摘要卡片 */}
      <div
        className="glass-panel"
        data-testid="mobile-month-summary-card"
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
            {t("table.netBalance")}
          </span>
          <span
            data-testid="summary-net-balance"
            style={{
              fontSize: "1.25rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color:
                netBalance > 0
                  ? "var(--ft-success)"
                  : netBalance < 0
                    ? "var(--ft-danger-rose)"
                    : "var(--ft-text-faint)",
            }}
          >
            {formatMoney(netBalance, "TWD", { signed: true })}
          </span>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "0.75rem",
          }}
        >
          <div>
            <div style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
              {t("table.totalIncome")}
            </div>
            <div
              data-testid="summary-total-income"
              style={{
                fontSize: "1rem",
                fontWeight: 700,
                color: "var(--ft-success)",
                fontVariantNumeric: "tabular-nums",
                marginTop: "2px",
              }}
            >
              {formatMoney(totalIncome, "TWD")}
            </div>
          </div>

          <div>
            <div style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
              {t("table.totalExpense")}
            </div>
            <div
              data-testid="summary-total-expense"
              style={{
                fontSize: "1rem",
                fontWeight: 700,
                color: "var(--ft-danger-rose)",
                fontVariantNumeric: "tabular-nums",
                marginTop: "2px",
              }}
            >
              {formatMoney(totalExpense, "TWD")}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <div
            data-testid="summary-broad-savings-rate"
            style={{
              fontSize: "0.75rem",
              color: "var(--ft-text-secondary)",
              display: "flex",
              justifyContent: "space-between",
              backgroundColor: "var(--ft-hover-wash)",
              padding: "4px 8px",
              borderRadius: "4px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span>{t("table.broadSavingsRate")}</span>
            <span style={{ fontWeight: 600 }}>
              {broadSavingsRate === null
                ? "-"
                : `${broadSavingsRate.toFixed(1)}%`}
            </span>
          </div>

          <div
            data-testid="summary-liquidity-savings-rate"
            style={{
              fontSize: "0.75rem",
              color: "var(--ft-text-secondary)",
              display: "flex",
              justifyContent: "space-between",
              backgroundColor: "var(--ft-hover-wash)",
              padding: "4px 8px",
              borderRadius: "4px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span>{t("table.liquiditySavingsRate")}</span>
            <span style={{ fontWeight: 600 }}>
              {liquiditySavingsRate === null
                ? "-"
                : `${liquiditySavingsRate.toFixed(1)}%`}
            </span>
          </div>

          <button
            type="button"
            data-testid="summary-savings-breakdown-toggle"
            aria-expanded={breakdownOpen}
            onClick={() => setBreakdownOpen((prev) => !prev)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              minHeight: "var(--ft-touch-min)",
              background: "transparent",
              border: "none",
              padding: "4px 8px",
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "var(--ft-text-muted)",
              cursor: "pointer",
            }}
          >
            <span>{t("savings.toggleLabel")}</span>
            {breakdownOpen ? (
              <ChevronUp size={14} aria-hidden />
            ) : (
              <ChevronDown size={14} aria-hidden />
            )}
          </button>

          {breakdownOpen ? (
            <SavingsBreakdownDetails
              breakdown={savingsBreakdown}
              title={t("savings.monthTitle", {
                month: formatMonthShortLabel(activeMonth),
              })}
              dataTestId="summary-savings-breakdown"
            />
          ) : null}
        </div>

        {investmentPnl !== 0 && (
          <div
            data-testid="summary-investment-pnl"
            style={{
              fontSize: "0.75rem",
              color: "var(--ft-text-secondary)",
              display: "flex",
              justifyContent: "space-between",
              backgroundColor: "var(--ft-hover-wash)",
              padding: "4px 8px",
              borderRadius: "4px",
            }}
          >
            <span>{t("table.investmentPnl")}</span>
            <span
              style={{
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                color:
                  investmentPnl > 0
                    ? "var(--ft-success)"
                    : "var(--ft-danger-rose)",
              }}
            >
              {formatMoney(investmentPnl, "TWD", { signed: true })}
            </span>
          </div>
        )}
      </div>

      {/* 分類收支卡片列表 */}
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
            {t("mobileLedger.categoryDetails")}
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

        {groupStats.filter(
          (g) => !g.hideHeader && (showZeroAmount || g.absTotal > 0),
        ).length === 0 ? (
          <div
            className="glass-panel"
            style={{
              padding: "2rem 1rem",
              textAlign: "center",
              color: "var(--ft-text-muted)",
              fontSize: "0.85rem",
            }}
          >
            {t("mobileLedger.empty")}
          </div>
        ) : (
          groupStats
            .filter((g) => !g.hideHeader && (showZeroAmount || g.absTotal > 0))
            .map((g) => {
              const isExpanded = !!expandedGroups[g.groupName];
              const pct =
                totalExpense > 0 && !g.isIncome
                  ? Math.min(100, (g.absTotal / totalExpense) * 100)
                  : 0;

              return (
                <div
                  key={g.groupName}
                  className="glass-panel"
                  data-testid={`group-card-${g.groupName}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    border: "1px solid var(--ft-border)",
                  }}
                >
                  {/* 卡片標題（可點擊展開/收合） */}
                  <button
                    type="button"
                    onClick={() => toggleGroupExpand(g.groupName)}
                    style={{
                      width: "100%",
                      padding: "0.85rem 1rem",
                      minHeight: "44px",
                      background: "none",
                      border: "none",
                      color: "var(--ft-text)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        width: "100%",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.95rem",
                            fontWeight: 700,
                            color: "var(--ft-text)",
                          }}
                        >
                          {g.groupName}
                        </span>
                        {g.subItems.length > 0 && (
                          <span
                            style={{
                              fontSize: "0.75rem",
                              color: "var(--ft-text-muted)",
                            }}
                          >
                            ({g.subItems.length})
                          </span>
                        )}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.95rem",
                            fontWeight: 700,
                            fontVariantNumeric: "tabular-nums",
                            color: g.isIncome
                              ? "var(--ft-success)"
                              : "var(--ft-danger-rose)",
                          }}
                        >
                          {formatMoney(g.total, "TWD", { signed: true })}
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={16} color="var(--ft-text-muted)" />
                        ) : (
                          <ChevronDown size={16} color="var(--ft-text-muted)" />
                        )}
                      </div>
                    </div>

                    {/* 支出佔比進度條 */}
                    {!g.isIncome && totalExpense > 0 && (
                      <div
                        style={{
                          width: "100%",
                          height: "3px",
                          backgroundColor: "var(--ft-border-subtle)",
                          borderRadius: "4px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            backgroundColor: "var(--ft-danger-rose)",
                            borderRadius: "4px",
                            opacity: 0.85,
                          }}
                        />
                      </div>
                    )}
                  </button>

                  {/* 展開之子科目明細 */}
                  {isExpanded && (
                    <div
                      style={{
                        backgroundColor: "var(--ft-surface)",
                        borderTop: "1px solid var(--ft-glass-border)",
                        padding: "0.5rem 1rem",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
                      {g.subItems.length === 0 ? (
                        <div
                          style={{
                            fontSize: "0.8rem",
                            color: "var(--ft-text-faint)",
                            padding: "4px 0",
                          }}
                        >
                          {t("mobileLedger.noSubItems")}
                        </div>
                      ) : (
                        g.subItems.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              fontSize: "0.85rem",
                              padding: "4px 0",
                              borderBottom: "1px solid var(--ft-hover-wash)",
                            }}
                          >
                            <span style={{ color: "var(--ft-text-secondary)" }}>
                              {item.name}
                            </span>
                            <span
                              style={{
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                color:
                                  item.amount > 0
                                    ? "var(--ft-success)"
                                    : item.amount < 0
                                      ? "var(--ft-danger-rose)"
                                      : "var(--ft-text-faint)",
                              }}
                            >
                              {formatMoney(item.amount, "TWD", {
                                signed: true,
                              })}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })
        )}
      </div>
    </div>
  );
}
