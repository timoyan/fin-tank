import { ChevronDown, ChevronUp } from "lucide-react";
import { type CSSProperties, useMemo, useState } from "react";
import { formatMoney } from "@/shared/lib/formatMoney";
import {
  calculateExpenseBreakdown,
  calculateYearlyCashflow,
  formatMonthShortLabel,
} from "../lib/cashflowChartData";
import type { DualSavingsContext, GroupConfig } from "../report.types";
import { CashflowBarChart } from "./CashflowBarChart";
import { ExpenseBreakdownBar } from "./ExpenseBreakdownBar";
import { SavingsBreakdownDetails } from "./SavingsBreakdownDetails";

interface MonthCashflowDashboardProps {
  months: string[];
  projections: Record<string, Record<string, number>>;
  groupsConfig: GroupConfig[];
  dualSavingsContext?: DualSavingsContext;
  reportYear: number;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
  defaultExpanded?: boolean;
}

const kpiCardStyle: CSSProperties = {
  padding: "0.6rem 0.8rem",
  borderRadius: "var(--ft-radius-md)",
  backgroundColor: "var(--ft-hover-wash)",
  border: "1px solid var(--ft-border-subtle)",
};
const kpiLabelStyle: CSSProperties = {
  fontSize: "0.7rem",
  color: "var(--ft-text-faint)",
};
const kpiValueStyle: CSSProperties = {
  fontSize: "1.05rem",
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
  // tighter than --ft-space-1 (4px) by design
  marginTop: "2px",
};

export function MonthCashflowDashboard({
  months,
  projections,
  groupsConfig,
  dualSavingsContext,
  reportYear,
  selectedMonth,
  onSelectMonth,
  defaultExpanded = false,
}: MonthCashflowDashboardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  // 計算年度收支總結與 12 個月走勢
  const yearlySummary = useMemo(
    () =>
      calculateYearlyCashflow(
        months,
        projections,
        groupsConfig,
        dualSavingsContext,
      ),
    [months, projections, groupsConfig, dualSavingsContext],
  );

  // 決定佔比條使用的月份：優先使用者選中月份，否則預設最新有資料的月份或第一個月
  const activeBreakdownMonth = useMemo(() => {
    if (selectedMonth && months.includes(selectedMonth)) {
      return selectedMonth;
    }
    // 找出最後一個有支出數據的月份
    for (let i = months.length - 1; i >= 0; i--) {
      const m = months[i];
      if (yearlySummary.monthsData[i]?.expense > 0) {
        return m;
      }
    }
    return months[0] || `${reportYear}.01`;
  }, [selectedMonth, months, yearlySummary.monthsData, reportYear]);

  const monthBreakdown = useMemo(() => {
    const data = projections[activeBreakdownMonth] || {};
    return calculateExpenseBreakdown(data, groupsConfig);
  }, [projections, activeBreakdownMonth, groupsConfig]);

  const {
    totalIncome,
    totalExpense,
    netBalance,
    averageBroadSavingsRate,
    averageLiquiditySavingsRate,
    yearlySavingsBreakdown,
  } = yearlySummary;

  const selectedMonthBar = useMemo(() => {
    if (!selectedMonth || !months.includes(selectedMonth)) return null;
    return (
      yearlySummary.monthsData.find((item) => item.month === selectedMonth) ??
      null
    );
  }, [selectedMonth, months, yearlySummary.monthsData]);

  const activeSavingsBreakdown = selectedMonthBar
    ? selectedMonthBar.savingsBreakdown
    : yearlySavingsBreakdown;
  const savingsBreakdownTitle = selectedMonthBar
    ? `${formatMonthShortLabel(selectedMonthBar.month)} 儲蓄拆解`
    : `${reportYear} 年儲蓄拆解`;

  return (
    <div
      className="glass-panel"
      data-testid="month-cashflow-dashboard"
      style={{
        padding: "1rem 1.25rem",
        borderRadius: "12px",
        display: "flex",
        flexDirection: "column",
        gap: "0.85rem",
        backgroundColor: "var(--ft-glass-bg, #fffaf4)",
        border: "1px solid var(--ft-border, #e3d5c6)",
        flexShrink: 0,
      }}
    >
      {/* 標題與折疊控制列 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.5rem",
        }}
      >
        <div
          style={{ display: "flex", alignItems: "baseline", gap: "0.75rem" }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: "0.95rem",
              fontWeight: 700,
              color: "var(--ft-accent-text)",
            }}
          >
            {reportYear} 年收支走勢看板
          </h3>
          {!isExpanded && (
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--ft-text-secondary)",
              }}
            >
              收入 {formatMoney(totalIncome, "TWD")} · 支出{" "}
              {formatMoney(totalExpense, "TWD")} · 結餘{" "}
              <span
                style={{
                  fontWeight: 600,
                  color:
                    netBalance >= 0
                      ? "var(--ft-success)"
                      : "var(--ft-danger-rose)",
                }}
              >
                {formatMoney(netBalance, "TWD", { signed: true })}
              </span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="ft-btn ft-btn--ghost"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            fontSize: "0.75rem",
            padding: "3px 8px",
            color: "var(--ft-text-muted)",
            cursor: "pointer",
          }}
          data-testid="toggle-dashboard-expand"
        >
          <span>{isExpanded ? "收起看板" : "展開看板"}</span>
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {isExpanded && (
        <div
          className="ft-cashflow-dashboard-layout"
          data-testid="cashflow-dashboard-layout"
        >
          <div
            className="ft-cashflow-dashboard-kpis"
            data-testid="cashflow-dashboard-kpis"
          >
            <div style={{ ...kpiCardStyle, gridColumn: "1 / -1" }}>
              <div style={kpiLabelStyle}>年度總結餘</div>
              <div
                data-testid="dashboard-kpi-net"
                style={{
                  ...kpiValueStyle,
                  color:
                    netBalance >= 0
                      ? "var(--ft-success)"
                      : "var(--ft-danger-rose)",
                }}
              >
                {formatMoney(netBalance, "TWD", { signed: true })}
              </div>
            </div>
            <div style={kpiCardStyle}>
              <div style={kpiLabelStyle}>年度總收入</div>
              <div
                data-testid="dashboard-kpi-income"
                style={{
                  ...kpiValueStyle,
                  color: "var(--ft-success)",
                }}
              >
                {formatMoney(totalIncome, "TWD")}
              </div>
            </div>
            <div style={kpiCardStyle}>
              <div style={kpiLabelStyle}>年度總支出</div>
              <div
                data-testid="dashboard-kpi-expense"
                style={{
                  ...kpiValueStyle,
                  color: "var(--ft-danger-rose)",
                }}
              >
                {formatMoney(totalExpense, "TWD")}
              </div>
            </div>
            <div style={kpiCardStyle}>
              <div style={kpiLabelStyle}>廣義儲蓄率</div>
              <div
                data-testid="dashboard-kpi-broad-savings-rate"
                style={{
                  ...kpiValueStyle,
                  color: "var(--ft-text-secondary)",
                }}
              >
                {averageBroadSavingsRate !== null
                  ? `${averageBroadSavingsRate.toFixed(1)}%`
                  : "-"}
              </div>
            </div>
            <div style={kpiCardStyle}>
              <div style={kpiLabelStyle}>流動性儲蓄率</div>
              <div
                data-testid="dashboard-kpi-liquidity-savings-rate"
                style={{
                  ...kpiValueStyle,
                  color: "var(--ft-text-secondary)",
                }}
              >
                {averageLiquiditySavingsRate !== null
                  ? `${averageLiquiditySavingsRate.toFixed(1)}%`
                  : "-"}
              </div>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <button
                type="button"
                data-testid="dashboard-savings-breakdown-toggle"
                aria-expanded={breakdownOpen}
                onClick={() => setBreakdownOpen((prev) => !prev)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  minHeight: "var(--ft-touch-min)",
                  background: "transparent",
                  border: "none",
                  padding: "2px 0",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "var(--ft-text-muted)",
                  cursor: "pointer",
                }}
              >
                <span>
                  {breakdownOpen ? "收起儲蓄拆解" : savingsBreakdownTitle}
                </span>
                {breakdownOpen ? (
                  <ChevronUp size={14} aria-hidden />
                ) : (
                  <ChevronDown size={14} aria-hidden />
                )}
              </button>
              {breakdownOpen ? (
                <SavingsBreakdownDetails
                  breakdown={activeSavingsBreakdown}
                  title={savingsBreakdownTitle}
                  dataTestId="dashboard-savings-breakdown"
                />
              ) : null}
            </div>
          </div>

          <div
            className="ft-cashflow-dashboard-bars"
            data-testid="cashflow-dashboard-bars"
          >
            <CashflowBarChart
              data={yearlySummary.monthsData}
              maxBarValue={yearlySummary.maxBarValue}
              selectedMonth={selectedMonth}
              onSelectMonth={onSelectMonth}
            />
          </div>

          <div
            className="ft-cashflow-dashboard-share"
            data-testid="cashflow-dashboard-share"
          >
            <ExpenseBreakdownBar
              breakdown={monthBreakdown}
              title={`${formatMonthShortLabel(activeBreakdownMonth)} 支出結構佔比`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
