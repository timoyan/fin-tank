import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import {
  computeAllocationShares,
  type NetWorthSnapshotRecord,
} from "@/shared/model/finance/netWorthHistory";
import { ft } from "@/shared/ui/tokens";

export interface NetWorthAllocationChartProps {
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>;
  amountsVisible: boolean;
}

export function NetWorthAllocationChart({
  snapshots,
  amountsVisible,
}: NetWorthAllocationChartProps) {
  const { t } = useTranslation("report");
  const rows = useMemo(
    () => snapshots.map((s) => computeAllocationShares(s)),
    [snapshots],
  );
  const showLoans = useMemo(() => rows.some((r) => r.loans > 0), [rows]);

  if (rows.length === 0) return null;

  return (
    <section
      className="glass-panel"
      aria-label={t("netWorth.allocationAria")}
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
          alignItems: "center",
          flexWrap: "wrap",
          gap: "8px",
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
          {t("netWorth.allocationTitle")}
        </h3>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "0.75rem",
            color: ft.textMuted,
          }}
        >
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: ft.accent,
                display: "inline-block",
              }}
            />
            {t("netWorth.allocationTanks")}
          </span>
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: ft.success,
                display: "inline-block",
              }}
            />
            {t("netWorth.allocationPortfolio")}
          </span>
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: ft.accentSky,
                display: "inline-block",
              }}
            />
            {t("netWorth.allocationShared")}
          </span>
          {showLoans ? (
            <span
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: ft.warning,
                  display: "inline-block",
                }}
              />
              {t("netWorth.allocationLoans")}
            </span>
          ) : null}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {rows.map((row) => (
          <div
            key={row.year_month}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              minWidth: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                flexWrap: "wrap",
                gap: "4px 8px",
                fontSize: "0.78rem",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span style={{ fontWeight: 600, color: ft.text }}>
                {row.year_month}
              </span>
              <span style={{ color: ft.textMuted }}>
                {t("netWorth.allocationRowText", {
                  tanks: row.tanksPct,
                  portfolio: row.portfolioPct,
                  shared: row.sharedBooksPct,
                })}
                {showLoans && row.loans > 0
                  ? t("netWorth.allocationRowLoans", {
                      loans: displayMoney(amountsVisible, row.loans, "TWD"),
                    })
                  : ""}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                width: "100%",
                height: "12px",
                borderRadius: ft.radiusSm,
                overflow: "hidden",
                background: ft.hoverWash,
                border: `1px solid ${ft.borderSubtle}`,
              }}
            >
              {row.tanksPct > 0 ? (
                <div
                  title={t("netWorth.allocationTitleTanks", {
                    pct: row.tanksPct,
                  })}
                  style={{
                    width: `${row.tanksPct}%`,
                    background: ft.accent,
                    height: "100%",
                  }}
                />
              ) : null}
              {row.portfolioPct > 0 ? (
                <div
                  title={t("netWorth.allocationTitlePortfolio", {
                    pct: row.portfolioPct,
                  })}
                  style={{
                    width: `${row.portfolioPct}%`,
                    background: ft.success,
                    height: "100%",
                  }}
                />
              ) : null}
              {row.sharedBooksPct > 0 ? (
                <div
                  title={t("netWorth.allocationTitleShared", {
                    pct: row.sharedBooksPct,
                  })}
                  style={{
                    width: `${row.sharedBooksPct}%`,
                    background: ft.accentSky,
                    height: "100%",
                  }}
                />
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
