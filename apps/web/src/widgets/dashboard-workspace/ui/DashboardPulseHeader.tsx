import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";

export type DashboardPulseHeaderProps = {
  monthTitle: string;
  monthIncome: number;
  monthExpenseAbs: number;
  monthBalance: number;
  personalNetWorth: {
    tanks: number;
    portfolio: number;
    personalTotal: number;
  };
  monthStatsError: string | null;
  netWorthError: string | null;
  onRecord: () => void;
};

/**
 * Top pulse band: current month heading, monthly cash-flow KPIs,
 * personal net worth summary (tanks + portfolio, excluding shared books & loans),
 * inline error alerts, and the primary Record button.
 */
export function DashboardPulseHeader({
  monthTitle,
  monthIncome,
  monthExpenseAbs,
  monthBalance,
  personalNetWorth,
  monthStatsError,
  netWorthError,
  onRecord,
}: DashboardPulseHeaderProps) {
  const { t } = useTranslation("dashboard");

  return (
    <header className="ft-overview-pulse">
      <div className="ft-overview-pulse-inner">
        <div className="ft-overview-pulse-main">
          <div className="ft-overview-pulse-heading">
            <h1>{monthTitle}</h1>
            <span className="ft-overview-networth-pill">
              {t("netWorth.excludesNote")}
            </span>
          </div>

          <fieldset
            aria-label={t("monthStatsAria")}
            className="ft-overview-kpis-fieldset"
          >
            <dl className="ft-overview-kpis">
              <div className="ft-overview-kpi-networth">
                <dt>{t("netWorth.label")}</dt>
                <dd>{formatMoney(personalNetWorth.personalTotal, "TWD")}</dd>
                <dd className="ft-overview-kpi-sub">
                  {t("netWorth.breakdown", {
                    tanks: formatMoney(personalNetWorth.tanks, "TWD"),
                    portfolio: formatMoney(personalNetWorth.portfolio, "TWD"),
                  })}
                </dd>
              </div>
              <div>
                <dt>{t("kpi.income")}</dt>
                <dd>{formatMoney(monthIncome, "TWD")}</dd>
              </div>
              <div>
                <dt>{t("kpi.expense")}</dt>
                <dd data-out="true">{formatMoney(monthExpenseAbs, "TWD")}</dd>
              </div>
              <div className="ft-overview-kpi-balance">
                <dt>{t("kpi.balance")}</dt>
                <dd
                  data-out={monthBalance < 0 ? "true" : undefined}
                  data-in={monthBalance > 0 ? "true" : undefined}
                >
                  {formatMoney(monthBalance, "TWD")}
                </dd>
              </div>
            </dl>
          </fieldset>

          {monthStatsError ? (
            <p
              role="alert"
              aria-live="assertive"
              className="ft-overview-inline-error"
            >
              {monthStatsError}
            </p>
          ) : null}
          {netWorthError ? (
            <p
              role="alert"
              aria-live="assertive"
              className="ft-overview-inline-error"
            >
              {netWorthError}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          className="settings-toolbar-btn primary ft-overview-record-btn"
          onClick={onRecord}
        >
          {t("record")}
        </button>
      </div>
    </header>
  );
}
