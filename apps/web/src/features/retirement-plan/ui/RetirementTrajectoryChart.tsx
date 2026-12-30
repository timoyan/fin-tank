import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber, getActiveLocale } from "@/shared/i18n";
import type {
  RetirementDisplayMode,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import type {
  RetirementYearProjectionRow,
  SimulationMarker,
} from "../lib/projectionEngine";
import {
  retirementCardTitleStyle,
  retirementSectionStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementTrajectoryChartProps {
  rows: readonly RetirementYearProjectionRow[];
  fireTargetTwd: number;
  displayMode: RetirementDisplayMode;
  targetMode?: RetirementTargetMode;
}

const MARKER_META: Record<
  SimulationMarker,
  { labelKey: string; color: string }
> = {
  retire: { labelKey: "chart.markerRetire", color: ft.accentSky },
  loan_paid_off: { labelKey: "chart.markerLoanPaidOff", color: ft.successPale },
  pension_start: {
    labelKey: "chart.markerPensionStart",
    color: ft.warningText,
  },
  depleted: { labelKey: "chart.markerDepleted", color: ft.dangerPale },
};

function formatFullTwd(value: number): string {
  return `NT$ ${formatNumber(Math.round(value))}`;
}

/**
 * Pure responsive SVG chart plotting ending retirement pool balance from
 * current age to life expectancy with milestone pins and interactive point inspection.
 */
export function RetirementTrajectoryChart({
  rows,
  fireTargetTwd,
  displayMode,
  targetMode = "living_expense",
}: RetirementTrajectoryChartProps) {
  const { t } = useTranslation("retirement");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const formatCompactTwd = (value: number): string => {
    const abs = Math.abs(value);
    const locale = getActiveLocale();
    if (locale === "zh-TW" || locale === "ja" || locale === "ko") {
      const billionUnit = locale === "ko" ? "억" : "億";
      const myriadUnit =
        locale === "zh-TW" ? "萬" : locale === "ja" ? "万" : "만";
      if (abs >= 100_000_000) {
        return `${(value / 100_000_000).toFixed(1)}${billionUnit}`;
      }
      if (abs >= 10_000) {
        return `${Math.round(value / 10_000).toLocaleString(locale)}${myriadUnit}`;
      }
      return Math.round(value).toLocaleString(locale);
    }
    if (abs >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1)}M`;
    }
    if (abs >= 1_000) {
      return `${Math.round(value / 1_000).toLocaleString("en-US")}k`;
    }
    return Math.round(value).toLocaleString("en-US");
  };

  const series = useMemo(
    () =>
      rows.map((r) => ({
        row: r,
        value: displayMode === "real" ? r.endTotalReal : r.endTotalNominal,
      })),
    [rows, displayMode],
  );

  if (series.length === 0) {
    return null;
  }

  const width = 760;
  const height = 270;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 34;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawValues = series.map((s) => s.value);
  const maxVal = Math.max(fireTargetTwd, ...rawValues, 100_000);
  const minVal = Math.min(0, ...rawValues);
  const span = Math.max(1, maxVal - minVal);

  const xOf = (idx: number) =>
    series.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (series.length - 1)) * plotW;

  const yOf = (val: number) => padTop + ((maxVal - val) / span) * plotH;

  const points = series
    .map((s, idx) => `${xOf(idx).toFixed(1)},${yOf(s.value).toFixed(1)}`)
    .join(" ");

  const zeroY = yOf(0);
  const targetY = yOf(fireTargetTwd);

  const activeIdx =
    selectedIndex !== null && selectedIndex < series.length
      ? selectedIndex
      : series.length - 1;
  const activePoint = series[activeIdx];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const v = minVal + span * t;
    return { v, y: yOf(v) };
  });

  const xStep = Math.max(1, Math.ceil(series.length / 8));

  return (
    <section
      className="glass-panel"
      aria-label={t("chart.sectionAria")}
      style={retirementSectionStyle}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px 16px",
        }}
      >
        <div>
          <h3 style={retirementCardTitleStyle}>
            {t("chart.title", {
              mode:
                displayMode === "real"
                  ? t("chart.modeReal")
                  : t("chart.modeNominal"),
            })}
          </h3>
          {activePoint && (
            <div
              style={{
                ...tabularNumStyle,
                fontSize: "0.875rem",
                color: ft.textSecondary,
                marginTop: "6px",
              }}
            >
              <strong>
                {t("chart.ageYear", {
                  age: activePoint.row.age,
                  year: activePoint.row.year,
                })}
              </strong>
              {t("chart.endingAsset")}
              <strong
                style={{
                  color: activePoint.value <= 0 ? ft.dangerPale : ft.accentText,
                }}
              >
                {formatFullTwd(activePoint.value)}
              </strong>
              {activePoint.row.markers.length > 0 && (
                <span>
                  {" | "}
                  {activePoint.row.markers
                    .map((m) => t(MARKER_META[m].labelKey))
                    .join(" · ")}
                </span>
              )}
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "0.8125rem",
            color: ft.textMuted,
          }}
        >
          {(Object.keys(MARKER_META) as SimulationMarker[]).map((key) => (
            <span
              key={key}
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: MARKER_META[key].color,
                  display: "inline-block",
                }}
              />
              {t(MARKER_META[key].labelKey)}
            </span>
          ))}
        </div>
      </div>

      <div style={{ width: "100%", overflowX: "auto" }}>
        <svg
          role="img"
          aria-label={t("chart.svgAria")}
          viewBox={`0 0 ${width} ${height}`}
          style={{
            width: "100%",
            minWidth: 460,
            height: "auto",
            display: "block",
          }}
        >
          {yTicks.map((tick) => (
            <g key={`y-${tick.v}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={tick.y}
                y2={tick.y}
                stroke={Math.abs(tick.v) < 1 ? ft.borderMuted : ft.borderFaint}
                strokeDasharray={Math.abs(tick.v) < 1 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill={ft.textMuted}
              >
                {formatCompactTwd(tick.v)}
              </text>
            </g>
          ))}

          {/* Zero baseline */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke={ft.border}
            strokeWidth="1"
          />

          {/* FIRE Target reference line */}
          {fireTargetTwd > 0 && (
            <g>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={targetY}
                y2={targetY}
                stroke={ft.accentBorder}
                strokeDasharray="6 4"
                strokeWidth="1.5"
              />
              <text
                x={width - padRight}
                y={Math.max(padTop - 8, targetY - 6)}
                textAnchor="end"
                fontSize="11"
                fill={ft.accentText}
              >
                {targetMode === "final_asset"
                  ? t("chart.targetFinalLabel")
                  : targetMode === "passive_income"
                    ? t("chart.targetPassiveLabel")
                    : t("chart.targetFireLabel")}
                {formatCompactTwd(fireTargetTwd)}
              </text>
            </g>
          )}

          {/* Asset curve */}
          <polyline
            fill="none"
            stroke={ft.accent}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points}
          />

          {/* Milestone pins and hoverable data nodes */}
          {series.map((s, idx) => {
            const cx = xOf(idx);
            const cy = yOf(s.value);
            const isSelected = idx === activeIdx;
            const primaryMarker = s.row.markers[0];

            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG <g> hit target cannot be replaced with HTML <button>
              <g
                key={s.row.age}
                role="button"
                tabIndex={0}
                aria-label={t("chart.nodeAria", {
                  age: s.row.age,
                  year: s.row.year,
                  value: formatCompactTwd(s.value),
                })}
                onMouseEnter={() => setSelectedIndex(idx)}
                onFocus={() => setSelectedIndex(idx)}
                onClick={() => setSelectedIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedIndex(idx);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                {/* Wider transparent hit target */}
                <rect
                  x={cx - plotW / (series.length * 2)}
                  y={padTop}
                  width={Math.max(8, plotW / series.length)}
                  height={plotH}
                  fill="transparent"
                />

                {primaryMarker && (
                  <>
                    <line
                      x1={cx}
                      x2={cx}
                      y1={padTop}
                      y2={cy}
                      stroke={MARKER_META[primaryMarker].color}
                      strokeDasharray="2 3"
                      strokeOpacity="0.6"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 6 : 4.5}
                      fill={MARKER_META[primaryMarker].color}
                      stroke={ft.surface}
                      strokeWidth="1.5"
                    />
                  </>
                )}

                {!primaryMarker && isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={5}
                    fill={ft.accent}
                    stroke={ft.surface}
                    strokeWidth="1.5"
                  />
                )}

                {idx % xStep === 0 && (
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fill={ft.textMuted}
                  >
                    {t("chart.ageAxis", { age: s.row.age })}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
