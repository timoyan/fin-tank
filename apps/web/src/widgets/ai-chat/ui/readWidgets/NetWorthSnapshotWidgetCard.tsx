import { useTranslation } from "react-i18next";
import { Kpi, kpiRowStyle, ReadWidgetCard } from "./cardShell";
import {
  ellipsisLabel,
  formatTwdAmount,
  tabular,
  tankDisplayName,
} from "./formatHelpers";
import type { NetWorthSnapshotWidget } from "./types";

export function NetWorthSnapshotWidgetCard({
  widget,
  dock,
  onNavigate,
}: {
  widget: NetWorthSnapshotWidget;
  dock: "desk" | "phone";
  onNavigate: () => void;
}) {
  const { t } = useTranslation("chat");
  return (
    <ReadWidgetCard
      ariaLabel={t("readWidgets.netWorth.ariaLabel")}
      shortcutTo="/personal"
      shortcutLabel={t("readWidgets.netWorth.shortcut")}
      dock={dock}
      onNavigate={onNavigate}
    >
      <div style={{ fontWeight: 600 }}>{t("readWidgets.netWorth.title")}</div>
      <div style={kpiRowStyle}>
        <Kpi
          label={t("readWidgets.netWorth.netWorth")}
          value={formatTwdAmount(widget.net_worth_twd)}
        />
        <Kpi
          label={t("readWidgets.netWorth.tanksSubtotal")}
          value={formatTwdAmount(widget.tanks_twd)}
        />
        <Kpi
          label={t("readWidgets.netWorth.investmentsSubtotal")}
          value={formatTwdAmount(widget.investments_twd)}
        />
      </div>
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
        {widget.top_tanks.map((row) => (
          <li
            key={`${row.bank_name ?? ""}-${row.name}-${row.currency}-${row.balance_native}-${row.balance_twd}`}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "var(--ft-space-2)",
              fontSize: "var(--ft-font-xs)",
              minWidth: 0,
            }}
          >
            <span style={ellipsisLabel}>
              {tankDisplayName(row.name, row.bank_name)}
              {row.currency !== "TWD" ? (
                <span
                  style={{
                    marginLeft: "var(--ft-space-1)",
                    color: "var(--ft-text-muted)",
                  }}
                >
                  {row.currency}
                </span>
              ) : null}
            </span>
            <span style={{ ...tabular, fontWeight: 600 }}>
              {formatTwdAmount(row.balance_twd)}
            </span>
          </li>
        ))}
      </ul>
      {widget.remaining_tank_count > 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "var(--ft-font-xs)",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("readWidgets.moreTanks", { count: widget.remaining_tank_count })}
        </p>
      ) : null}
    </ReadWidgetCard>
  );
}
