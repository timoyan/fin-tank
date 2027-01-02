import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CategoryItem } from "@/shared/model/finance/types";
import { formatMonthShortLabel } from "../lib/cashflowChartData";
import { groupMonthTotal } from "../lib/groupMonthTotal";
import { monthReportSummary } from "../lib/monthReportSummary";
import type { DualSavingsContext, GroupConfig } from "../report.types";
import { MobileGroupCard, type MobileGroupStat } from "./MobileGroupCard";
import { MobileMonthSummaryCard } from "./MobileMonthSummaryCard";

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

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [showZeroAmount, setShowZeroAmount] = useState(false);

  const toggleGroupExpand = (groupName: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const monthData = projections[activeMonth] || {};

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

  const groupStats: MobileGroupStat[] = useMemo(() => {
    return groupsConfig.map((group) => {
      const val = groupMonthTotal(group, monthData);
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
        isIncome: val > 0,
        subItems: showZeroAmount ? allSubItems : nonZeroSubItems,
      };
    });
  }, [groupsConfig, monthData, categoryNameMap, showZeroAmount]);

  const visibleGroups = groupStats.filter(
    (g) => !g.hideHeader && (showZeroAmount || g.absTotal > 0),
  );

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

      <MobileMonthSummaryCard
        activeMonth={activeMonth}
        summary={monthSummary}
        breakdownOpen={breakdownOpen}
        onToggleBreakdown={() => setBreakdownOpen((prev) => !prev)}
      />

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

        {visibleGroups.length === 0 ? (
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
          visibleGroups.map((g) => (
            <MobileGroupCard
              key={g.groupName}
              group={g}
              totalExpense={monthSummary.totalExpense}
              isExpanded={!!expandedGroups[g.groupName]}
              onToggle={() => toggleGroupExpand(g.groupName)}
            />
          ))
        )}
      </div>
    </div>
  );
}
