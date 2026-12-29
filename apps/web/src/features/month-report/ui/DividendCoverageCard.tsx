import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import type { DividendCoverageSummary } from "@/shared/model/finance/dividendReport";
import { ft } from "@/shared/ui/tokens";

export interface DividendCoverageCardProps {
  coverage: DividendCoverageSummary;
  amountsVisible: boolean;
}

export function DividendCoverageCard({
  coverage,
  amountsVisible,
}: DividendCoverageCardProps) {
  const { t } = useTranslation("report");
  const { annualizedMonthlyTwd, actualExpense, retirementExpense } = coverage;

  return (
    <section
      className="glass-panel"
      aria-label={t("dividend.coverageAria")}
      style={{
        padding: "1rem",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
        gap: "1rem",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "8px",
          }}
        >
          <span
            style={{ fontSize: "0.85rem", fontWeight: 600, color: ft.text }}
          >
            {t("dividend.actualCoverage")}
          </span>
          <span
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: actualExpense ? ft.accentPale : ft.textFaint,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {actualExpense ? `${actualExpense.ratioPercent.toFixed(1)}%` : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("dividend.actualCoverage")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            actualExpense ? Math.round(actualExpense.barPercent) : 0
          }
          style={{
            height: 8,
            borderRadius: 999,
            background: ft.hoverWash,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${actualExpense ? actualExpense.barPercent : 0}%`,
              background: "var(--ft-accent)",
              borderRadius: 999,
            }}
          />
        </div>
        <p style={{ margin: 0, fontSize: "0.75rem", color: ft.textMuted }}>
          {actualExpense
            ? t("dividend.actualCoverageDesc", {
                annual: displayMoney(
                  amountsVisible,
                  annualizedMonthlyTwd,
                  "TWD",
                ),
                expense: displayMoney(
                  amountsVisible,
                  actualExpense.monthlyExpenseTwd,
                  "TWD",
                ),
                months: actualExpense.activeMonthCount,
              })
            : t("dividend.actualCoverageEmpty")}
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "8px",
          }}
        >
          <span
            style={{ fontSize: "0.85rem", fontWeight: 600, color: ft.text }}
          >
            {t("dividend.retireCoverage")}
          </span>
          <span
            style={{
              fontSize: "1rem",
              fontWeight: 700,
              color: retirementExpense ? ft.success : ft.textFaint,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {retirementExpense
              ? `${retirementExpense.ratioPercent.toFixed(1)}%`
              : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("dividend.retireCoverage")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            retirementExpense ? Math.round(retirementExpense.barPercent) : 0
          }
          style={{
            height: 8,
            borderRadius: 999,
            background: ft.hoverWash,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${retirementExpense ? retirementExpense.barPercent : 0}%`,
              background: "var(--ft-success)",
              borderRadius: 999,
            }}
          />
        </div>
        <p style={{ margin: 0, fontSize: "0.75rem", color: ft.textMuted }}>
          {retirementExpense
            ? t("dividend.retireCoverageDesc", {
                annual: displayMoney(
                  amountsVisible,
                  annualizedMonthlyTwd,
                  "TWD",
                ),
                expense: displayMoney(
                  amountsVisible,
                  retirementExpense.monthlyExpenseTwd,
                  "TWD",
                ),
              })
            : t("dividend.retireCoverageEmpty")}
        </p>
      </div>
    </section>
  );
}
