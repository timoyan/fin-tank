import { useTranslation } from "react-i18next";
import { Kpi, kpiRowStyle, ReadWidgetCard } from "./cardShell";
import {
  ellipsisLabel,
  formatPct,
  formatTwdAmount,
  tabular,
} from "./formatHelpers";
import type { PortfolioHoldingsSummaryWidget } from "./types";

export function PortfolioHoldingsWidgetCard({
  widget,
  dock,
  onNavigate,
}: {
  widget: PortfolioHoldingsSummaryWidget;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  const { t } = useTranslation("chat");
  const pnlColor = (n: number) =>
    n > 0
      ? "var(--ft-income-text)"
      : n < 0
        ? "var(--ft-expense-text)"
        : "var(--ft-text-muted)";
  const pnlTone = pnlColor(widget.total_unrealized_pnl_twd);

  return (
    <ReadWidgetCard
      ariaLabel={t("readWidgets.portfolio.ariaLabel")}
      shortcutTo="/personal"
      shortcutLabel={t("readWidgets.portfolio.shortcut")}
      dock={dock}
      onNavigate={onNavigate}
    >
      <div style={{ fontWeight: 600 }}>{t("readWidgets.portfolio.title")}</div>
      <div style={kpiRowStyle}>
        <Kpi
          label={t("readWidgets.portfolio.totalMarket")}
          value={formatTwdAmount(widget.total_market_twd)}
        />
        <div style={{ minWidth: 0, flex: "1 1 120px" }}>
          <div
            style={{
              fontSize: "var(--ft-font-xs)",
              color: "var(--ft-text-muted)",
              ...ellipsisLabel,
            }}
          >
            {t("readWidgets.portfolio.unrealizedPnl")}
          </div>
          <div
            style={{
              fontWeight: 600,
              color: pnlTone,
              ...tabular,
              ...ellipsisLabel,
            }}
          >
            {formatTwdAmount(widget.total_unrealized_pnl_twd)} (
            {formatPct(widget.total_return_pct)})
          </div>
        </div>
      </div>
      {widget.holding_count === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "var(--ft-font-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("readWidgets.portfolio.empty")}
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--ft-space-1)",
          }}
        >
          {widget.holdings.map((h) => (
            <li
              key={`${h.symbol}-${h.name}-${h.market_value_twd}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "var(--ft-space-2)",
                fontSize: "var(--ft-font-xs)",
                minWidth: 0,
              }}
            >
              <span style={ellipsisLabel}>
                {h.symbol} · {h.name}
              </span>
              <span
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: 2,
                  flexShrink: 0,
                }}
              >
                <span style={{ ...tabular, fontWeight: 600 }}>
                  {formatTwdAmount(h.market_value_twd)}
                </span>
                <span
                  style={{
                    ...tabular,
                    color: pnlColor(h.unrealized_pnl_twd),
                    fontSize: "var(--ft-font-xs)",
                  }}
                >
                  {formatTwdAmount(h.unrealized_pnl_twd)} (
                  {formatPct(h.return_pct)})
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {widget.remaining_count > 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "var(--ft-font-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("readWidgets.moreHoldings", { count: widget.remaining_count })}
        </p>
      ) : null}
    </ReadWidgetCard>
  );
}
