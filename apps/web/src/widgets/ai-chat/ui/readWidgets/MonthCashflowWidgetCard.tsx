import { useTranslation } from "react-i18next";
import { Kpi, kpiRowStyle, ReadWidgetCard } from "./cardShell";
import {
  ellipsisLabel,
  formatMonthLabel,
  formatTwdAmount,
  tabular,
} from "./formatHelpers";
import type { MonthCashflowSummaryWidget } from "./types";

export function MonthCashflowWidgetCard({
  widget,
  dock,
  onNavigate,
}: {
  widget: MonthCashflowSummaryWidget;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <ReadWidgetCard
      ariaLabel={t("readWidgets.monthCashflow.ariaLabel")}
      shortcutTo="/"
      shortcutLabel={t("readWidgets.monthCashflow.shortcut")}
      dock={dock}
      onNavigate={onNavigate}
    >
      <div style={{ fontWeight: 600, ...ellipsisLabel }}>
        {t("readWidgets.monthCashflow.title", {
          month: formatMonthLabel(widget.month),
        })}
      </div>
      <div style={kpiRowStyle}>
        <Kpi
          label={t("readWidgets.monthCashflow.income")}
          value={formatTwdAmount(widget.income_twd)}
          tone="income"
        />
        <Kpi
          label={t("readWidgets.monthCashflow.expense")}
          value={formatTwdAmount(widget.expense_twd)}
          tone="expense"
        />
        <Kpi
          label={t("readWidgets.monthCashflow.net")}
          value={formatTwdAmount(widget.net_twd)}
        />
      </div>
      {widget.top_categories.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "var(--ft-font-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("readWidgets.monthCashflow.emptyCategories")}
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
          {widget.top_categories.map((cat) => (
            <li key={cat.name} style={{ minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "var(--ft-space-2)",
                  fontSize: "var(--ft-font-xs)",
                }}
              >
                <span style={ellipsisLabel}>{cat.name}</span>
                <span style={{ ...tabular, color: "var(--ft-expense-text)" }}>
                  {formatTwdAmount(cat.amount_twd)}
                </span>
              </div>
              <div
                style={{
                  marginTop: 2,
                  height: 4,
                  borderRadius: "var(--ft-radius-sm)",
                  background: "var(--ft-border-subtle)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${cat.share_pct}%`,
                    height: "100%",
                    background: "var(--ft-expense-text)",
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </ReadWidgetCard>
  );
}
