import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import { useAmountsVisible } from "@/shared/lib/useAmountsVisible";
import type { DividendCoverageSummary } from "@/shared/model/finance/dividendReport";
import { ft } from "@/shared/ui/tokens";

export interface DividendCoverageSummaryCardProps {
  coverage: DividendCoverageSummary;
  loading?: boolean;
}

export function DividendCoverageSummaryCard({
  coverage,
  loading = false,
}: DividendCoverageSummaryCardProps) {
  const { t } = useTranslation("retirement");
  const amountsVisible = useAmountsVisible();

  const { year, annualTotalTwd, annualizedMonthlyTwd, retirementExpense } =
    coverage;

  return (
    <section
      className="glass-panel"
      aria-label={t("dividend.sectionAria")}
      style={{
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "0.9rem", fontWeight: 600, color: ft.text }}>
          {t("dividend.title", { year })}
        </span>
        <span
          style={{
            fontSize: "1.05rem",
            fontWeight: 700,
            color: retirementExpense ? ft.success : ft.textFaint,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {loading
            ? t("dividend.loading")
            : retirementExpense
              ? `${retirementExpense.ratioPercent.toFixed(1)}%`
              : "—"}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={t("dividend.progressAria")}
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

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
          fontSize: "0.78rem",
          color: ft.textMuted,
        }}
      >
        <span>
          {t("dividend.ytdTotal", {
            total: displayMoney(amountsVisible, annualTotalTwd, "TWD"),
            monthly: displayMoney(amountsVisible, annualizedMonthlyTwd, "TWD"),
          })}
        </span>
        <span>
          {!retirementExpense
            ? t("dividend.hintSetExpense")
            : annualTotalTwd === 0
              ? t("dividend.hintNoDividends")
              : t("dividend.hintTargetExpense", {
                  amount: displayMoney(
                    amountsVisible,
                    retirementExpense.monthlyExpenseTwd,
                    "TWD",
                  ),
                })}
        </span>
      </div>
    </section>
  );
}
