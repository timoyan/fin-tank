import type React from "react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatMoney } from "@/shared/lib/formatMoney";
import { useFinanceStore } from "@/shared/model/finance/store";
import { buildDashboardMonthCashRows } from "./dashboardMonthCashRows";
import {
  formatSharedHoldingAmount,
  useDashboardWorkspace,
} from "./useDashboardWorkspace";

function shortDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[2]}/${match[3]}`;
}

const MONTH_STATS_ERROR_STYLE: React.CSSProperties = {
  margin: "10px 0 0",
  fontSize: "0.8rem",
  color: "var(--ft-danger)",
};

/** 總覽：本月統計頂帶；其下流水與共享雙欄（窄螢幕堆疊）。 */
export default function DashboardWorkspace({
  onRecord,
}: {
  onRecord: () => void;
}) {
  const { t } = useTranslation("dashboard");
  const ws = useDashboardWorkspace();
  const transactions = useFinanceStore((s) => s.transactions || []);

  const monthBalance = ws.monthIncome - Math.abs(ws.monthExpense);
  const monthExpenseAbs = Math.abs(ws.monthExpense);
  const monthTitle = ws.monthKey.replace("-", ".");

  const rows = useMemo(
    () =>
      buildDashboardMonthCashRows(
        ws.monthKey,
        transactions,
        ws.recentCashTx,
        ws.categoryName,
        t("fallback.uncategorized"),
      ),
    [transactions, ws.monthKey, ws.categoryName, ws.recentCashTx, t],
  );

  const hasShared =
    ws.activeLedgers.length > 0 || ws.activeSharedBooks.length > 0;

  return (
    <div className="ft-overview">
      <header className="ft-overview-pulse">
        <div className="ft-overview-pulse-main">
          <h1>{monthTitle}</h1>
          <fieldset
            aria-label={t("monthStatsAria")}
            style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
          >
            <dl className="ft-overview-kpis">
              <div>
                <dt>{t("kpi.income")}</dt>
                <dd>{formatMoney(ws.monthIncome, "TWD")}</dd>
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
          {ws.monthStatsError ? (
            <p
              role="alert"
              aria-live="assertive"
              style={MONTH_STATS_ERROR_STYLE}
            >
              {ws.monthStatsError}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="settings-toolbar-btn primary"
          onClick={onRecord}
          style={{ minHeight: 44, height: "auto" }}
        >
          {t("record")}
        </button>
      </header>

      <div className="ft-overview-twin">
        <section
          className="ft-overview-cash"
          aria-busy={ws.recentStatsLoading || undefined}
        >
          <h2 className="ft-overview-panel-title">{t("cash.title")}</h2>
          <div className="ft-overview-table-wrap">
            <table className="ft-overview-table">
              <caption className="ft-sr-only">{t("cash.caption")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("cash.columns.date")}</th>
                  <th scope="col">{t("cash.columns.summary")}</th>
                  <th scope="col">{t("cash.columns.amount")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3}>{t("cash.empty")}</td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      data-out={row.amount < 0 ? "true" : undefined}
                    >
                      <td>{shortDate(row.date)}</td>
                      <td>
                        <Link
                          to={`/personal?tx=${encodeURIComponent(row.id)}`}
                          className="ft-overview-tx-link"
                          aria-label={t("cash.editLinkAria", {
                            summary: row.summary,
                          })}
                        >
                          {row.summary}
                        </Link>
                      </td>
                      <td>{formatMoney(row.amount, row.currency)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="ft-overview-shared" aria-label={t("shared.title")}>
          <h2 className="ft-overview-panel-title">{t("shared.title")}</h2>
          {hasShared ? (
            <div className="ft-overview-shared-body">
              {ws.activeLedgers.length > 0 ? (
                <div className="ft-overview-shared-block">
                  <h3>{t("shared.ledgers")}</h3>
                  {ws.activeLedgers.map((ledger) => (
                    <Link
                      key={ledger.id}
                      to={`/share?ledger=${encodeURIComponent(ledger.id)}`}
                      className="ft-overview-shared-link"
                    >
                      <span>{ledger.name}</span>
                      <span>{formatMoney(ledger.netTWD, "TWD")}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
              {ws.activeSharedBooks.length > 0 ? (
                <div className="ft-overview-shared-block">
                  <h3>{t("shared.books")}</h3>
                  {ws.activeSharedBooks.map((book) => (
                    <Link
                      key={book.id}
                      to={`/share?book=${encodeURIComponent(book.id)}`}
                      className="ft-overview-shared-link"
                    >
                      <span>{book.name}</span>
                      <span>
                        {formatSharedHoldingAmount(
                          book.totalEquity,
                          book.totalEquityTwd,
                          book.currency,
                        )}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="ft-overview-shared-empty">{t("shared.empty")}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
