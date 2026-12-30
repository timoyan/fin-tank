import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { ExpenseBreakdownResult } from "./dashboardExpenseBreakdown";

export type ExpenseBreakdownCardProps = {
  breakdown: ExpenseBreakdownResult;
};

/**
 * Monthly Expense Breakdown card (Top 5 categories + aggregated Remaining)
 * with horizontal proportional bars and TWD amounts.
 */
export function ExpenseBreakdownCard({ breakdown }: ExpenseBreakdownCardProps) {
  const { t } = useTranslation("dashboard");

  return (
    <section
      className="ft-overview-breakdown"
      aria-label={t("breakdown.title")}
    >
      <div className="ft-overview-section-head">
        <h2 className="ft-overview-panel-title">{t("breakdown.title")}</h2>
        {breakdown.totalTwd > 0 ? (
          <span className="ft-overview-breakdown-total">
            {t("breakdown.totalLabel")} {formatMoney(breakdown.totalTwd, "TWD")}
          </span>
        ) : null}
      </div>

      {breakdown.items.length === 0 ? (
        <p className="ft-overview-card-empty">{t("breakdown.empty")}</p>
      ) : (
        <ul className="ft-overview-breakdown-list">
          {breakdown.items.map((item) => (
            <li key={item.id} className="ft-overview-breakdown-item">
              <div className="ft-overview-breakdown-row">
                <span
                  className="ft-overview-breakdown-label"
                  title={item.label}
                >
                  {item.label}
                </span>
                <span className="ft-overview-breakdown-meta">
                  <span>{formatMoney(item.amountTwd, "TWD")}</span>
                  <span className="ft-overview-breakdown-pct">
                    {item.percent}%
                  </span>
                </span>
              </div>
              <div className="ft-overview-breakdown-track" aria-hidden="true">
                <div
                  className="ft-overview-breakdown-fill"
                  data-other={item.isOther ? "true" : undefined}
                  style={{ width: `${item.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
