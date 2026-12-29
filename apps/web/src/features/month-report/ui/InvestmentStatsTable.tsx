import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { PersonalInvestMonthRow } from "../lib/personalInvestMonthStats";
import {
  MONTH_REPORT_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_ROW_STYLE,
  MonthReportTableLayout,
} from "./MonthReportTableLayout";

interface InvestmentStatsTableProps {
  months: string[];
  rows: PersonalInvestMonthRow[];
  totalsByCurrency?: Record<string, Record<string, number>>;
  sellTotalsByCurrency?: Record<string, Record<string, number>>;
  netTotalsByCurrency?: Record<string, Record<string, number>>;
}

function formatSignedMoney(val: number, currency: string): string {
  if (val < 0) return `-${formatMoney(Math.abs(val), currency)}`;
  return formatMoney(val, currency);
}

function footerCellStyle(
  rowsFromBottom: number,
  extra: CSSProperties,
): CSSProperties {
  const footerRowHeightPx = 42;
  return {
    padding: "10px 12px",
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
    borderRight: "1px solid var(--ft-hover-wash)",
    position: "sticky",
    bottom: rowsFromBottom * footerRowHeightPx,
    backgroundColor: "var(--ft-surface)",
    zIndex: 10,
    ...extra,
  };
}

function footerFirstColStyle(rowsFromBottom: number): CSSProperties {
  const footerRowHeightPx = 42;
  return {
    ...MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
    bottom: rowsFromBottom * footerRowHeightPx,
  };
}

export default function InvestmentStatsTable({
  months,
  rows,
  totalsByCurrency,
  sellTotalsByCurrency,
  netTotalsByCurrency,
}: InvestmentStatsTableProps) {
  const { t } = useTranslation("report");
  const currencies = Array.from(
    new Set([
      ...Object.keys(totalsByCurrency || {}),
      ...Object.keys(sellTotalsByCurrency || {}),
      ...Object.keys(netTotalsByCurrency || {}),
    ]),
  );

  const footerRows: Array<{
    key: string;
    testId: string;
    label: string;
    currency: string;
    kind: "buy" | "sell" | "net";
    values: Record<string, number>;
    activeMonths: Set<string>;
  }> = [];

  for (const currency of currencies) {
    const buyMap = totalsByCurrency?.[currency] || {};
    const sellMap = sellTotalsByCurrency?.[currency] || {};
    const netRaw = netTotalsByCurrency?.[currency] || {};
    const activeMonths = new Set<string>();
    const netMap: Record<string, number> = {};
    for (const m of months) {
      const b = buyMap[m] || 0;
      const s = sellMap[m] || 0;
      const n = m in netRaw ? netRaw[m] : b - s;
      netMap[m] = n;
      if (b > 0 || s > 0 || n !== 0) activeMonths.add(m);
    }
    footerRows.push(
      {
        key: `${currency}-buy`,
        testId: `invest-footer-buy-${currency}`,
        label: t("invest.totalBuy", { currency }),
        currency,
        kind: "buy",
        values: buyMap,
        activeMonths,
      },
      {
        key: `${currency}-sell`,
        testId: `invest-footer-sell-${currency}`,
        label: t("invest.totalSell", { currency }),
        currency,
        kind: "sell",
        values: sellMap,
        activeMonths,
      },
      {
        key: `${currency}-net`,
        testId: `invest-footer-net-${currency}`,
        label: t("invest.netInvest", { currency }),
        currency,
        kind: "net",
        values: netMap,
        activeMonths,
      },
    );
  }

  const footerContent =
    footerRows.length > 0
      ? footerRows.map((fRow, idx) => {
          const rowsFromBottom = footerRows.length - 1 - idx;
          return (
            <tr
              key={fRow.key}
              data-testid={fRow.testId}
              style={MONTH_REPORT_FOOTER_ROW_STYLE}
            >
              <td style={footerFirstColStyle(rowsFromBottom)}>{fRow.label}</td>
              {months.map((month) => {
                const val = fRow.values[month] || 0;
                const hasMonthActivity = fRow.activeMonths.has(month);
                const isZeroDisplay =
                  fRow.kind === "net" ? !hasMonthActivity : val === 0;
                let color = "var(--ft-text-faint)";
                if (!isZeroDisplay) {
                  if (fRow.kind === "buy") {
                    color = "var(--ft-danger-rose)";
                  } else if (fRow.kind === "sell") {
                    color = "var(--ft-success)";
                  } else if (val > 0) {
                    color = "var(--ft-danger-rose)";
                  } else if (val < 0) {
                    color = "var(--ft-success)";
                  } else {
                    color = "var(--ft-text-muted)";
                  }
                }
                return (
                  <td
                    key={month}
                    style={footerCellStyle(rowsFromBottom, {
                      fontWeight: fRow.kind === "net" ? 700 : 600,
                      color,
                    })}
                  >
                    {isZeroDisplay
                      ? "-"
                      : formatSignedMoney(val, fRow.currency)}
                  </td>
                );
              })}
            </tr>
          );
        })
      : undefined;

  return (
    <MonthReportTableLayout
      description={t("invest.description")}
      firstColumnLabel={t("invest.firstCol")}
      months={months}
      isEmpty={rows.length === 0}
      emptyMessage={t("invest.empty")}
      footer={footerContent}
      testId="month-report-invest-stats"
    >
      {rows.map((row) => (
        <tr
          key={row.instrumentId}
          data-testid="month-report-invest-row"
          data-instrument-id={row.instrumentId}
          style={{
            borderBottom: "1px solid var(--ft-hover-wash)",
          }}
        >
          <td
            style={{
              ...MONTH_REPORT_FIRST_COL_STYLE,
              color: "var(--ft-text-dim)",
            }}
            title={row.label}
          >
            {row.label}
          </td>
          {months.map((month) => {
            const buy = row.monthSpend[month] || 0;
            const sell = row.monthSell?.[month] || 0;
            const net =
              row.monthNet && month in row.monthNet
                ? row.monthNet[month]
                : buy - sell;
            const hasActivity = buy > 0 || sell > 0 || net !== 0;
            let color = "var(--ft-text-faint)";
            if (hasActivity) {
              if (net > 0) color = "var(--ft-danger-rose)";
              else if (net < 0) color = "var(--ft-success)";
              else color = "var(--ft-text-muted)";
            }

            let detailText: string | null = null;
            if (buy > 0 && sell > 0) {
              detailText = t("invest.buySellPair", {
                buy: formatMoney(buy, "TWD"),
                sell: formatMoney(sell, "TWD"),
              });
            } else if (sell > 0) {
              detailText = t("invest.sellShort", {
                amount: formatMoney(sell, "TWD"),
              });
            }

            return (
              <td
                key={month}
                style={{
                  padding: "10px 12px",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  color,
                  borderRight: "1px solid var(--ft-hover-wash)",
                }}
              >
                {!hasActivity ? (
                  "-"
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: "2px",
                    }}
                  >
                    <span>{formatSignedMoney(net, "TWD")}</span>
                    {detailText ? (
                      <span
                        style={{
                          fontSize: "0.7rem",
                          color: "var(--ft-text-muted)",
                          fontWeight: 500,
                        }}
                      >
                        {detailText}
                      </span>
                    ) : null}
                  </div>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </MonthReportTableLayout>
  );
}
