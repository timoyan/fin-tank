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
        淨資產總計 (TWD)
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
            ["資產", totalAssets],
            ["持倉", portfolioMarket],
            ["共享持有", sharedBooksEquity],
          ] as const
        ).map(([label, value]) => (
          <div key={label} style={{ minWidth: 0 }}>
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
                      label === "共享持有"
                        ? "（本人在共享投資簿的資本帳戶持有）"
                        : ""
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
