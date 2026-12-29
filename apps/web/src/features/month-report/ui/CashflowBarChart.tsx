import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { MonthlyCashflowBarData } from "../lib/cashflowChartData";

interface CashflowBarChartProps {
  data: MonthlyCashflowBarData[];
  maxBarValue: number;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
}

export function CashflowBarChart({
  data,
  maxBarValue,
  selectedMonth,
  onSelectMonth,
}: CashflowBarChartProps) {
  const { t } = useTranslation("report");
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  // SVG 座標空間定義
  const totalWidth = 600;
  const totalHeight = 150;
  const chartTop = 15;
  const chartBottom = 115;
  const chartHeight = chartBottom - chartTop; // 100px 可用柱狀高度
  const colWidth = totalWidth / 12; // 50px per month
  const barWidth = 9;
  const barGap = 3;

  const effectiveMax = maxBarValue > 0 ? maxBarValue : 1000;

  return (
    <div
      style={{
        width: "100%",
        overflowX: "auto",
        WebkitOverflowScrolling: "touch",
      }}
      data-testid="cashflow-bar-chart"
    >
      <div style={{ minWidth: "480px", position: "relative" }}>
        <svg
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          role="img"
          aria-labelledby="cashflow-bar-chart-title"
        >
          <title id="cashflow-bar-chart-title">
            {t("dashboard.chartTitle")}
          </title>
          {/* 背景參考基準線 (50% 與 100%) */}
          <line
            x1="0"
            y1={chartTop}
            x2={totalWidth}
            y2={chartTop}
            stroke="var(--ft-border-subtle, #efe6db)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <line
            x1="0"
            y1={chartTop + chartHeight / 2}
            x2={totalWidth}
            y2={chartTop + chartHeight / 2}
            stroke="var(--ft-border-subtle, #efe6db)"
            strokeDasharray="4 4"
            strokeWidth="1"
          />
          <line
            x1="0"
            y1={chartBottom}
            x2={totalWidth}
            y2={chartBottom}
            stroke="var(--ft-border, #e3d5c6)"
            strokeWidth="1"
          />

          {/* 12 個月份柱狀與指標 */}
          {data.map((d, i) => {
            const colX = i * colWidth;
            const isSelected = selectedMonth === d.month;
            const isHovered = hoveredMonth === d.month;

            const incomeHeight = Math.min(
              chartHeight,
              Math.max(
                d.income > 0 ? 2 : 0,
                (d.income / effectiveMax) * chartHeight,
              ),
            );
            const expenseHeight = Math.min(
              chartHeight,
              Math.max(
                d.expense > 0 ? 2 : 0,
                (d.expense / effectiveMax) * chartHeight,
              ),
            );

            const incomeY = chartBottom - incomeHeight;
            const expenseY = chartBottom - expenseHeight;

            const barCenterX = colX + colWidth / 2;
            const incomeX = barCenterX - barWidth - barGap / 2;
            const expenseX = barCenterX + barGap / 2;

            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG group as button
              <g
                key={d.month}
                role="button"
                tabIndex={0}
                style={{ cursor: "pointer" }}
                onClick={() => onSelectMonth?.(d.month)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectMonth?.(d.month);
                  }
                }}
                onMouseEnter={() => setHoveredMonth(d.month)}
                onMouseLeave={() => setHoveredMonth(null)}
                data-testid={`bar-month-${d.month}`}
              >
                <title>
                  {`${d.monthLabel} (${d.month})\n${t("dashboard.legendIncome")}: ${formatMoney(d.income, "TWD")}\n${t("dashboard.legendExpense")}: ${formatMoney(d.expense, "TWD")}\n${t("dashboard.yearNet")}: ${formatMoney(d.netBalance, "TWD", { signed: true })}\n${t("dashboard.broadRate")}: ${d.broadSavingsRate !== null ? `${d.broadSavingsRate.toFixed(1)}%` : "-"}\n${t("dashboard.liquidityRate")}: ${d.liquiditySavingsRate !== null ? `${d.liquiditySavingsRate.toFixed(1)}%` : "-"}`}
                </title>

                {/* 選中或懸停背景高亮 */}
                {(isSelected || isHovered) && (
                  <rect
                    x={colX + 2}
                    y={chartTop - 6}
                    width={colWidth - 4}
                    height={totalHeight - chartTop}
                    rx="6"
                    fill={
                      isSelected
                        ? "var(--ft-accent-soft, #efe4d6)"
                        : "var(--ft-hover-wash, #efe4d6)"
                    }
                  />
                )}

                {/* 收入柱 (綠色) */}
                {incomeHeight > 0 && (
                  <rect
                    x={incomeX}
                    y={incomeY}
                    width={barWidth}
                    height={incomeHeight}
                    rx="2"
                    fill="var(--ft-success, #047857)"
                    opacity={isSelected || !selectedMonth ? 1 : 0.6}
                  />
                )}

                {/* 支出柱 (玫瑰紅) */}
                {expenseHeight > 0 && (
                  <rect
                    x={expenseX}
                    y={expenseY}
                    width={barWidth}
                    height={expenseHeight}
                    rx="2"
                    fill="var(--ft-danger-rose, #9f2d2d)"
                    opacity={isSelected || !selectedMonth ? 1 : 0.6}
                  />
                )}

                {/* 月份名稱 */}
                <text
                  x={barCenterX}
                  y={chartBottom + 16}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSelected ? "700" : "500"}
                  fill={
                    isSelected
                      ? "var(--ft-accent-text, #2c241e)"
                      : "var(--ft-text-muted, #5a4638)"
                  }
                >
                  {d.monthLabel}
                </text>

                {/* 當月盈虧指示符號 (小圓點) */}
                {d.income > 0 || d.expense > 0 ? (
                  <circle
                    cx={barCenterX}
                    cy={chartBottom + 26}
                    r="2.5"
                    fill={
                      d.netBalance >= 0
                        ? "var(--ft-success, #047857)"
                        : "var(--ft-danger-rose, #9f2d2d)"
                    }
                  />
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>

      {/* 圖例 Legend */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: "1.25rem",
          marginTop: "4px",
          fontSize: "0.75rem",
          color: "var(--ft-text-secondary, #3c2e24)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
          <span
            style={{
              width: "10px",
              height: "10px",
              borderRadius: "4px",
              backgroundColor: "var(--ft-success, #047857)",
            }}
          />
          <span>{t("dashboard.legendIncome")}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
          <span
            style={{
              width: "10px",
              height: "10px",
              borderRadius: "4px",
              backgroundColor: "var(--ft-danger-rose, #9f2d2d)",
            }}
          />
          <span>{t("dashboard.legendExpense")}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
          <span
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              backgroundColor: "var(--ft-success, #047857)",
            }}
          />
          <span style={{ fontSize: "0.7rem", color: "var(--ft-text-faint)" }}>
            {t("dashboard.legendDot")}
          </span>
        </div>
      </div>
    </div>
  );
}
