import { formatMoney } from "@/shared/lib/formatMoney";
import type { DualSavingsBreakdown } from "../report.types";

export interface SavingsBreakdownDetailsProps {
  breakdown: DualSavingsBreakdown;
  title?: string;
  dataTestId?: string;
}

const containerStyle: React.CSSProperties = {
  marginTop: 8,
  padding: "10px 12px",
  borderRadius: "var(--ft-radius-lg)",
  border: "1px solid var(--ft-border)",
  background: "var(--ft-wash-subtle)",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "6px 12px",
};

const itemStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  minWidth: 0,
};

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  color: "var(--ft-text-muted)",
  display: "flex",
  alignItems: "center",
  gap: 4,
  flexWrap: "wrap",
};

const valueStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
  color: "var(--ft-text)",
};

const badgeStyle: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  padding: "1px 5px",
  borderRadius: "var(--ft-radius-sm)",
  background: "var(--ft-surface)",
  border: "1px solid var(--ft-border)",
  color: "var(--ft-text-muted)",
};

const footerStyle: React.CSSProperties = {
  borderTop: "1px solid var(--ft-border)",
  paddingTop: 6,
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "4px 12px",
  fontSize: 11,
  color: "var(--ft-text-muted)",
  fontVariantNumeric: "tabular-nums",
};

export function SavingsBreakdownDetails({
  breakdown,
  title,
  dataTestId,
}: SavingsBreakdownDetailsProps) {
  const showBroadIncomeBase =
    breakdown.broadIncomeTwd !== breakdown.liquidityIncomeTwd;

  return (
    <div style={containerStyle} data-testid={dataTestId}>
      {title ? (
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "var(--ft-text-muted)",
          }}
        >
          {title}
        </div>
      ) : null}

      <dl style={{ ...gridStyle, margin: 0 }}>
        <div style={itemStyle}>
          <dt style={labelStyle}>現金留存</dt>
          <dd style={{ ...valueStyle, margin: 0 }}>
            {formatMoney(breakdown.cashRetentionTwd, "TWD", { signed: true })}
          </dd>
        </div>

        <div style={itemStyle}>
          <dt style={labelStyle}>股票／基金淨投入</dt>
          <dd style={{ ...valueStyle, margin: 0 }}>
            {formatMoney(breakdown.investNetTwd, "TWD", { signed: true })}
          </dd>
        </div>

        <div style={itemStyle}>
          <dt style={labelStyle}>房貸本金</dt>
          <dd style={{ ...valueStyle, margin: 0 }}>
            {formatMoney(breakdown.mortgagePrincipalTwd, "TWD")}
          </dd>
        </div>

        <div style={itemStyle}>
          <dt style={labelStyle}>
            <span>勞退自提</span>
            {breakdown.voluntaryPensionSource === "retirement_plan" ? (
              <span style={badgeStyle}>(退休設定估算)</span>
            ) : null}
          </dt>
          <dd style={{ ...valueStyle, margin: 0 }}>
            {formatMoney(breakdown.voluntaryPensionTwd, "TWD")}
          </dd>
        </div>
      </dl>

      <div style={footerStyle}>
        <span>
          流動性儲蓄{" "}
          <strong style={{ color: "var(--ft-text)" }}>
            {formatMoney(breakdown.liquiditySavingsTwd, "TWD", {
              signed: true,
            })}
          </strong>
          {" → "}
          廣義儲蓄{" "}
          <strong style={{ color: "var(--ft-text)" }}>
            {formatMoney(breakdown.broadSavingsTwd, "TWD", { signed: true })}
          </strong>
        </span>
        {showBroadIncomeBase ? (
          <span>
            廣義收入基準{" "}
            <strong style={{ color: "var(--ft-text)" }}>
              {formatMoney(breakdown.broadIncomeTwd, "TWD")}
            </strong>
          </span>
        ) : null}
      </div>
    </div>
  );
}
