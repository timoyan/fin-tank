import { useTranslation } from "react-i18next";
import { Kpi, kpiRowStyle, ReadWidgetCard } from "./cardShell";
import { ellipsisLabel, formatTwdAmount } from "./formatHelpers";
import type { RetirementProgressWidget } from "./types";

export function RetirementProgressWidgetCard({
  widget,
  dock,
  onNavigate,
}: {
  widget: RetirementProgressWidget;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  const { t } = useTranslation("chat");
  const shortcutTo = dock === "phone" ? "/more?tab=retirement" : "/retirement";
  const showSetup =
    widget.status === "unconfigured" || widget.status === "empty";
  const barPct = Math.min(100, Math.max(0, widget.progress_pct));
  const surplusGapLabel =
    widget.surplus_or_gap_twd >= 0
      ? t("readWidgets.retirement.surplus")
      : t("readWidgets.retirement.gap");

  return (
    <ReadWidgetCard
      ariaLabel={t("readWidgets.retirement.ariaLabel")}
      shortcutTo={shortcutTo}
      shortcutLabel={t("readWidgets.retirement.shortcut")}
      dock={dock}
      onNavigate={onNavigate}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--ft-space-2)",
          minWidth: 0,
        }}
      >
        <span style={{ fontWeight: 600, ...ellipsisLabel }}>
          {t("readWidgets.retirement.title")}
        </span>
        <span
          style={{
            fontSize: "var(--ft-font-xs)",
            padding: "1px var(--ft-space-1)",
            borderRadius: "var(--ft-radius-sm)",
            border: "1px solid var(--ft-border-subtle)",
            color: "var(--ft-text-muted)",
            flexShrink: 0,
          }}
        >
          {t(`readWidgets.retirement.status.${widget.status}`)}
        </span>
      </div>
      {showSetup ? (
        <p
          style={{
            margin: 0,
            fontSize: "var(--ft-font-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          {t(`readWidgets.retirement.setup.${widget.status}`)}
        </p>
      ) : (
        <>
          <div
            style={{
              height: 8,
              borderRadius: "var(--ft-radius-sm)",
              background: "var(--ft-border-subtle)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${barPct}%`,
                height: "100%",
                background: "var(--ft-accent)",
              }}
            />
          </div>
          <div style={kpiRowStyle}>
            <Kpi
              label={t("readWidgets.retirement.progress")}
              value={`${Math.round(widget.progress_pct)}%`}
            />
            <Kpi
              label={surplusGapLabel}
              value={formatTwdAmount(Math.abs(widget.surplus_or_gap_twd))}
            />
            {widget.current_age !== null &&
            widget.target_retirement_age !== null ? (
              <Kpi
                label={t("readWidgets.retirement.ageHorizon")}
                value={t("readWidgets.retirement.ageRange", {
                  current: widget.current_age,
                  target: widget.target_retirement_age,
                })}
              />
            ) : null}
          </div>
        </>
      )}
    </ReadWidgetCard>
  );
}
