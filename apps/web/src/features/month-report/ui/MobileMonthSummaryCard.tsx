import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { formatMonthShortLabel } from "../lib/cashflowChartData";
import type { MonthReportSummary } from "../lib/monthReportSummary";
import { SavingsBreakdownDetails } from "./SavingsBreakdownDetails";

export function MobileMonthSummaryCard({
  activeMonth,
  summary,
  breakdownOpen,
  onToggleBreakdown,
}: {
  activeMonth: string;
  summary: MonthReportSummary;
  breakdownOpen: boolean;
  onToggleBreakdown: () => void;
}) {
  const { t } = useTranslation("report");
  const {
    totalIncome,
    totalExpense,
    netBalance,
    broadSavingsRate,
    liquiditySavingsRate,
    savingsBreakdown,
    investmentPnl,
  } = summary;

  return (
    <div
      className="glass-panel"
      data-testid="mobile-month-summary-card"
      style={{
        padding: "1.25rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid var(--ft-glass-border)",
          paddingBottom: "0.75rem",
        }}
      >
        <span style={{ fontSize: "0.85rem", color: "var(--ft-text-faint)" }}>
          {t("table.netBalance")}
        </span>
        <span
          data-testid="summary-net-balance"
          style={{
            fontSize: "1.25rem",
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
            color:
              netBalance > 0
                ? "var(--ft-success)"
                : netBalance < 0
                  ? "var(--ft-danger-rose)"
                  : "var(--ft-text-faint)",
          }}
        >
          {formatMoney(netBalance, "TWD", { signed: true })}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "0.75rem",
        }}
      >
        <div>
          <div style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
            {t("table.totalIncome")}
          </div>
          <div
            data-testid="summary-total-income"
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: "var(--ft-success)",
              fontVariantNumeric: "tabular-nums",
              marginTop: "2px",
            }}
          >
            {formatMoney(totalIncome, "TWD")}
          </div>
        </div>

        <div>
          <div style={{ fontSize: "0.75rem", color: "var(--ft-text-faint)" }}>
            {t("table.totalExpense")}
          </div>
          <div
            data-testid="summary-total-expense"
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: "var(--ft-danger-rose)",
              fontVariantNumeric: "tabular-nums",
              marginTop: "2px",
            }}
          >
            {formatMoney(totalExpense, "TWD")}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "6px",
        }}
      >
        <div
          data-testid="summary-broad-savings-rate"
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-secondary)",
            display: "flex",
            justifyContent: "space-between",
            backgroundColor: "var(--ft-hover-wash)",
            padding: "4px 8px",
            borderRadius: "4px",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span>{t("table.broadSavingsRate")}</span>
          <span style={{ fontWeight: 600 }}>
            {broadSavingsRate === null
              ? "-"
              : `${broadSavingsRate.toFixed(1)}%`}
          </span>
        </div>

        <div
          data-testid="summary-liquidity-savings-rate"
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-secondary)",
            display: "flex",
            justifyContent: "space-between",
            backgroundColor: "var(--ft-hover-wash)",
            padding: "4px 8px",
            borderRadius: "4px",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span>{t("table.liquiditySavingsRate")}</span>
          <span style={{ fontWeight: 600 }}>
            {liquiditySavingsRate === null
              ? "-"
              : `${liquiditySavingsRate.toFixed(1)}%`}
          </span>
        </div>

        <button
          type="button"
          data-testid="summary-savings-breakdown-toggle"
          aria-expanded={breakdownOpen}
          onClick={onToggleBreakdown}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            minHeight: "var(--ft-touch-min)",
            background: "transparent",
            border: "none",
            padding: "4px 8px",
            fontSize: "0.75rem",
            fontWeight: 600,
            color: "var(--ft-text-muted)",
            cursor: "pointer",
          }}
        >
          <span>{t("savings.toggleLabel")}</span>
          {breakdownOpen ? (
            <ChevronUp size={14} aria-hidden />
          ) : (
            <ChevronDown size={14} aria-hidden />
          )}
        </button>

        {breakdownOpen ? (
          <SavingsBreakdownDetails
            breakdown={savingsBreakdown}
            title={t("savings.monthTitle", {
              month: formatMonthShortLabel(activeMonth),
            })}
            dataTestId="summary-savings-breakdown"
          />
        ) : null}
      </div>

      {investmentPnl !== 0 && (
        <div
          data-testid="summary-investment-pnl"
          style={{
            fontSize: "0.75rem",
            color: "var(--ft-text-secondary)",
            display: "flex",
            justifyContent: "space-between",
            backgroundColor: "var(--ft-hover-wash)",
            padding: "4px 8px",
            borderRadius: "4px",
          }}
        >
          <span>{t("table.investmentPnl")}</span>
          <span
            style={{
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color:
                investmentPnl > 0
                  ? "var(--ft-success)"
                  : "var(--ft-danger-rose)",
            }}
          >
            {formatMoney(investmentPnl, "TWD", { signed: true })}
          </span>
        </div>
      )}
    </div>
  );
}
