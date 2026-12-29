import type React from "react";
import { useMemo } from "react";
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
      ),
    [transactions, ws.monthKey, ws.categoryName, ws.recentCashTx],
  );

  const hasShared =
    ws.activeLedgers.length > 0 || ws.activeSharedBooks.length > 0;

  return (
    <div className="ft-overview">
      <header className="ft-overview-pulse">
        <div className="ft-overview-pulse-main">
          <h1>{monthTitle}</h1>
          <fieldset
            aria-label="本月統計"
            style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
          >
            <dl className="ft-overview-kpis">
              <div>
                <dt>收入</dt>
                <dd>{formatMoney(ws.monthIncome, "TWD")}</dd>
              </div>
              <div>
                <dt>支出</dt>
                <dd data-out="true">{formatMoney(monthExpenseAbs, "TWD")}</dd>
              </div>
              <div className="ft-overview-kpi-balance">
                <dt>結餘</dt>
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
          記帳
        </button>
      </header>

      <div className="ft-overview-twin">
        <section
          className="ft-overview-cash"
          aria-busy={ws.recentStatsLoading || undefined}
        >
          <h2 className="ft-overview-panel-title">本月流水</h2>
          <div className="ft-overview-table-wrap">
            <table className="ft-overview-table">
              <caption className="ft-sr-only">本月交易流水</caption>
              <thead>
                <tr>
                  <th scope="col">日期</th>
                  <th scope="col">摘要</th>
                  <th scope="col">金額</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={3}>本月尚無交易</td>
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
                          aria-label={`${row.summary}，編輯流水`}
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

        <aside className="ft-overview-shared" aria-label="共享">
          <h2 className="ft-overview-panel-title">共享</h2>
          {hasShared ? (
            <div className="ft-overview-shared-body">
              {ws.activeLedgers.length > 0 ? (
                <div className="ft-overview-shared-block">
                  <h3>共享帳本</h3>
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
                  <h3>共享投資</h3>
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
            <p className="ft-overview-shared-empty">尚無進行中的共享</p>
          )}
        </aside>
      </div>
    </div>
  );
}
