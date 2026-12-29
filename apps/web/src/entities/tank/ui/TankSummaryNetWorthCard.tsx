import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { balanceColor, displayMoney } from "./tankSummaryHelpers";

type TankSummaryNetWorthCardProps = {
  isNarrow: boolean;
  amountsVisible: boolean;
  netWorth: number;
  totalAssets: number;
  portfolioMarket: number;
  sharedBooksEquity: number;
};

export function TankSummaryNetWorthCard({
  isNarrow,
  amountsVisible,
  netWorth,
  totalAssets,
  portfolioMarket,
  sharedBooksEquity,
}: TankSummaryNetWorthCardProps) {
  const { t } = useTranslation("tanks");
  return (
    <div
      className="glass-panel-light"
      style={{
        padding: isNarrow ? "1rem" : "1.25rem",
        borderRadius: "10px",
        background: "var(--ft-glass-bg)",
      }}
    >
      <div
        style={{
          fontSize: "0.8rem",
          color: "var(--ft-text-muted)",
          marginBottom: "4px",
        }}
      >
        {t("netWorth.total")}
      </div>
      <div
        style={{
          fontSize: isNarrow ? "1.6rem" : "1.75rem",
          fontWeight: "bold",
          color: amountsVisible
            ? balanceColor(netWorth)
            : "var(--ft-text-muted)",
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.02em",
        }}
      >
        {displayMoney(amountsVisible, netWorth, "TWD")}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isNarrow ? "1fr 1fr" : "1fr 1fr 1fr",
          gap: "0.5rem",
          marginTop: "0.75rem",
          borderTop: "1px solid var(--ft-hover-wash)",
          paddingTop: "0.75rem",
        }}
      >
        {(
          [
            ["assets", t("netWorth.assets"), totalAssets],
            ["holdings", t("netWorth.holdings"), portfolioMarket],
            ["shared", t("netWorth.shared"), sharedBooksEquity],
          ] as const
        ).map(([key, label, value]) => (
          <div key={key} style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: "0.68rem",
                color: "var(--ft-text-faint)",
                marginBottom: 2,
              }}
            >
              {label}
            </div>
            <div
              style={{
                fontSize: isNarrow ? "0.78rem" : "0.82rem",
                color: "var(--ft-text-dim)",
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
              title={
                amountsVisible
                  ? `${label} ${formatMoney(value, "TWD")}${
                      key === "shared" ? t("netWorth.sharedTooltipSuffix") : ""
                    }`
                  : undefined
              }
            >
              {displayMoney(amountsVisible, value, "TWD")}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
