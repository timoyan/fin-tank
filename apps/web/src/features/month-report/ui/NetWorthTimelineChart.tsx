import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber, getActiveLocale } from "@/shared/i18n";
import { displayMoney } from "@/shared/lib/displayMoney";
import {
  computeTimelineCoords,
  getSnapshotMetricValue,
  type NetWorthSnapshotRecord,
} from "@/shared/model/finance/netWorthHistory";
import { ft } from "@/shared/ui/tokens";

export interface NetWorthTimelineChartProps {
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>;
  deductLoans: boolean;
  amountsVisible: boolean;
  selectedMonth: string | null;
  onSelectMonth: (month: string) => void;
}

const CHART_DIMS = {
  width: 720,
  height: 250,
  padLeft: 64,
  padRight: 24,
  padTop: 22,
  padBottom: 34,
};

function formatCompactTick(
  value: number,
  amountsVisible: boolean,
  t: ReturnType<typeof useTranslation<"report">>["t"],
): string {
  if (!amountsVisible) return "•••";
  const abs = Math.abs(value);
  const locale = getActiveLocale();
  if (locale === "zh-TW" || locale === "ja" || locale === "ko") {
    if (abs >= 100_000_000) {
      return t("netWorth.compactBillion", {
        val: (value / 100_000_000).toFixed(1),
      });
    }
    if (abs >= 10_000) {
      return t("netWorth.compactMillion", {
        val: formatNumber(Math.round(value / 10_000)),
      });
    }
    return formatNumber(Math.round(value));
  }
  if (abs >= 1_000_000_000) {
    return t("netWorth.compactBillion", {
      val: (value / 1_000_000_000).toFixed(1),
    });
  }
  if (abs >= 1_000_000) {
    return t("netWorth.compactMillion", {
      val: (value / 1_000_000).toFixed(1),
    });
  }
  if (abs >= 1_000) {
    return t("netWorth.compactThousand", {
      val: Math.round(value / 1_000),
    });
  }
  return formatNumber(Math.round(value));
}

export function NetWorthTimelineChart({
  snapshots,
  deductLoans,
  amountsVisible,
  selectedMonth,
  onSelectMonth,
}: NetWorthTimelineChartProps) {
  const { t } = useTranslation("report");
  const coords = useMemo(
    () => computeTimelineCoords(snapshots, deductLoans, CHART_DIMS),
    [snapshots, deductLoans],
  );

  if (coords.points.length === 0) {
    return null;
  }

  const activePoint =
    coords.points.find((p) => p.snapshot.year_month === selectedMonth) ??
    coords.points[coords.points.length - 1];

  const labelStep = Math.max(1, Math.ceil(coords.points.length / 8));

  return (
    <section
      className="glass-panel"
      aria-label={t("netWorth.timelineAria")}
      style={{
        padding: "1rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "8px 16px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "0.95rem",
            fontWeight: 600,
            color: ft.text,
          }}
        >
          {deductLoans
            ? t("netWorth.timelineTitleLoans")
            : t("netWorth.timelineTitle")}
        </h3>
        {coords.points.length === 1 ? (
          <span style={{ fontSize: "0.78rem", color: ft.textMuted }}>
            {t("netWorth.timelineSingleHint")}
          </span>
        ) : (
          <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
            {t("netWorth.timelineHint")}
          </span>
        )}
      </div>

      {/* Interactive inspector bar */}
      <div
        aria-live="polite"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 16px",
          padding: "8px 12px",
          borderRadius: ft.radiusMd,
          background: ft.hoverWash,
          border: `1px solid ${ft.borderSubtle}`,
          fontSize: "0.82rem",
          color: ft.textSecondary,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <strong style={{ color: ft.text }}>
          {activePoint.snapshot.year_month}
        </strong>
        <span>
          {deductLoans
            ? t("netWorth.netAfterLoansLabel")
            : t("netWorth.netTotalLabel")}
          ：
          <strong
            style={{
              color:
                getSnapshotMetricValue(activePoint.snapshot, deductLoans) < 0
                  ? ft.danger
                  : ft.accentText,
            }}
          >
            {displayMoney(
              amountsVisible,
              getSnapshotMetricValue(activePoint.snapshot, deductLoans),
              "TWD",
            )}
          </strong>
        </span>
        <span>
          {t("netWorth.tanksLabel")}{" "}
          {displayMoney(amountsVisible, activePoint.snapshot.tanks_twd, "TWD")}
        </span>
        <span>
          {t("netWorth.portfolioLabel")}{" "}
          {displayMoney(
            amountsVisible,
            activePoint.snapshot.portfolio_twd,
            "TWD",
          )}
        </span>
        <span>
          {t("netWorth.sharedLabel")}{" "}
          {displayMoney(
            amountsVisible,
            activePoint.snapshot.shared_books_twd,
            "TWD",
          )}
        </span>
        {activePoint.snapshot.loans_twd > 0 ? (
          <span style={{ color: ft.warningText }}>
            {t("netWorth.loansLabel")}{" "}
            {displayMoney(
              amountsVisible,
              activePoint.snapshot.loans_twd,
              "TWD",
            )}
          </span>
        ) : null}
      </div>

      <div style={{ width: "100%", overflowX: "auto", minWidth: 0 }}>
        <svg
          role="img"
          aria-label={t("netWorth.lineChartAria")}
          viewBox={`0 0 ${CHART_DIMS.width} ${CHART_DIMS.height}`}
          style={{
            width: "100%",
            height: "auto",
            display: "block",
          }}
        >
          {/* Y-axis ticks */}
          {coords.yTicks.map((tick) => (
            <g key={`yt-${tick.y.toFixed(1)}`}>
              <line
                x1={CHART_DIMS.padLeft}
                x2={CHART_DIMS.width - CHART_DIMS.padRight}
                y1={tick.y}
                y2={tick.y}
                stroke={ft.borderFaint}
                strokeDasharray="3 3"
              />
              <text
                x={CHART_DIMS.padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill={ft.textMuted}
              >
                {formatCompactTick(tick.value, amountsVisible, t)}
              </text>
            </g>
          ))}

          {/* Zero baseline */}
          <line
            x1={CHART_DIMS.padLeft}
            x2={CHART_DIMS.width - CHART_DIMS.padRight}
            y1={coords.zeroY}
            y2={coords.zeroY}
            stroke={coords.hasNegative ? ft.borderMuted : ft.border}
            strokeWidth={coords.hasNegative ? "1.5" : "1"}
          />

          {/* Area under line */}
          {coords.areaPath ? (
            <path d={coords.areaPath} fill={ft.accentSoft} opacity="0.35" />
          ) : null}

          {/* Trend polyline */}
          {coords.points.length > 1 ? (
            <polyline
              fill="none"
              stroke={ft.accent}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={coords.polyline}
            />
          ) : null}

          {/* Interactive nodes */}
          {coords.points.map((pt, idx) => {
            const isSelected =
              pt.snapshot.year_month === activePoint.snapshot.year_month;
            const showLabel =
              idx % labelStep === 0 || idx === coords.points.length - 1;
            const nodeAria = `${pt.snapshot.year_month} ${displayMoney(
              amountsVisible,
              pt.value,
              "TWD",
            )}`;
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG <g> hit target cannot be replaced with HTML <button>
              <g
                key={pt.snapshot.year_month}
                role="button"
                tabIndex={0}
                aria-label={nodeAria}
                onClick={() => onSelectMonth(pt.snapshot.year_month)}
                onMouseEnter={() => onSelectMonth(pt.snapshot.year_month)}
                onFocus={() => onSelectMonth(pt.snapshot.year_month)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectMonth(pt.snapshot.year_month);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 6 : 4}
                  fill={pt.value < 0 ? ft.danger : ft.accent}
                  stroke={ft.surface}
                  strokeWidth="2"
                />
                {showLabel ? (
                  <text
                    x={pt.x}
                    y={CHART_DIMS.height - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fill={isSelected ? ft.text : ft.textMuted}
                    fontWeight={isSelected ? "600" : "400"}
                  >
                    {pt.snapshot.year_month.slice(2)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
