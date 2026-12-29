import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import type { MonthlyDividendBucket } from "@/shared/model/finance/dividendReport";
import { ft } from "@/shared/ui/tokens";

export interface DividendCalendarChartProps {
  year: number;
  series: ReadonlyArray<MonthlyDividendBucket>;
  selectedMonth: string | null;
  onSelectMonth: (month: string | null) => void;
  amountsVisible: boolean;
}

export function DividendCalendarChart({
  year,
  series,
  selectedMonth,
  onSelectMonth,
  amountsVisible,
}: DividendCalendarChartProps) {
  const { t } = useTranslation("report");
  const maxTotal = Math.max(1, ...series.map((b) => Math.max(0, b.totalTwd)));

  const svgWidth = 600;
  const svgHeight = 128;
  const barSlot = svgWidth / 12;
  const barWidth = 28;
  const chartBottom = 104;
  const maxBarHeight = 84;

  return (
    <section
      className="glass-panel"
      aria-label={t("dividend.calendarAria", { year })}
      style={{
        padding: "1rem",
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
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: "0.95rem",
              fontWeight: 600,
              color: ft.text,
            }}
          >
            {t("dividend.calendarTitle")}
          </h3>
          <p
            style={{
              margin: "2px 0 0",
              fontSize: "0.75rem",
              color: ft.textMuted,
            }}
          >
            {t("dividend.calendarHint")}
          </p>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            fontSize: "0.75rem",
            color: ft.textMuted,
          }}
        >
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: "var(--ft-accent)",
                display: "inline-block",
              }}
            />
            {t("dividend.legendCash")}
          </span>
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: "var(--ft-success)",
                display: "inline-block",
              }}
            />
            {t("dividend.legendDrip")}
          </span>
        </div>
      </div>

      <div style={{ width: "100%", overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          role="img"
          aria-label={t("dividend.chartAria", { year })}
          style={{
            width: "100%",
            minWidth: 320,
            height: 128,
            display: "block",
          }}
        >
          <line
            x1={0}
            y1={chartBottom}
            x2={svgWidth}
            y2={chartBottom}
            stroke="var(--ft-border-subtle)"
            strokeWidth={1}
          />
          {series.map((b, idx) => {
            const x = idx * barSlot + (barSlot - barWidth) / 2;
            const cashH =
              b.cashTwd > 0
                ? Math.max(2, (b.cashTwd / maxTotal) * maxBarHeight)
                : 0;
            const dripH =
              b.dripTwd > 0
                ? Math.max(2, (b.dripTwd / maxTotal) * maxBarHeight)
                : 0;
            const isSelected = selectedMonth === b.month;
            const opacity = selectedMonth && !isSelected ? 0.35 : 1;

            return (
              <g key={b.month} opacity={opacity}>
                {cashH > 0 ? (
                  <rect
                    x={x}
                    y={chartBottom - cashH}
                    width={barWidth}
                    height={cashH}
                    rx={3}
                    fill="var(--ft-accent)"
                  />
                ) : null}
                {dripH > 0 ? (
                  <rect
                    x={x}
                    y={chartBottom - cashH - dripH}
                    width={barWidth}
                    height={dripH}
                    rx={3}
                    fill="var(--ft-success)"
                  />
                ) : null}
                <text
                  x={x + barWidth / 2}
                  y={svgHeight - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fill={
                    isSelected
                      ? "var(--ft-accent-pale)"
                      : "var(--ft-text-muted)"
                  }
                  fontWeight={isSelected ? 700 : 400}
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))",
          gap: "8px",
        }}
      >
        {series.map((b) => {
          const isSelected = selectedMonth === b.month;
          const hasPayout = b.totalTwd > 0;
          return (
            <button
              key={b.month}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectMonth(isSelected ? null : b.month)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "4px",
                padding: "8px 10px",
                minHeight: 44,
                borderRadius: ft.radiusMd,
                border: isSelected
                  ? `1px solid ${ft.accentBorder}`
                  : `1px solid ${ft.borderSubtle}`,
                background: isSelected
                  ? ft.accentSoft
                  : hasPayout
                    ? ft.glassBg
                    : "transparent",
                color: ft.text,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  width: "100%",
                  fontSize: "0.75rem",
                  color: isSelected ? ft.accentPale : ft.textMuted,
                  fontWeight: 600,
                }}
              >
                <span>{b.label}</span>
                {b.count > 0 ? (
                  <span>{t("dividend.payoutCount", { count: b.count })}</span>
                ) : null}
              </div>
              <div
                style={{
                  fontSize: "0.85rem",
                  fontWeight: hasPayout ? 600 : 400,
                  color: hasPayout ? ft.text : ft.textFaint,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {hasPayout
                  ? displayMoney(amountsVisible, b.totalTwd, "TWD")
                  : "—"}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
