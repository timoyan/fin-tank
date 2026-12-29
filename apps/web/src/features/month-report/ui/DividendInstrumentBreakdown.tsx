import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import type { DividendYearStatsResponse } from "@/shared/lib/useYearStatsQuery";
import { ft } from "@/shared/ui/tokens";
import {
  MONTH_REPORT_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_ROW_STYLE,
  MonthReportTableLayout,
} from "./MonthReportTableLayout";

export interface DividendInstrumentBreakdownProps {
  year: number;
  months: string[];
  stats: DividendYearStatsResponse;
  amountsVisible: boolean;
}

function dotToDashMonth(monthDot: string): string {
  return monthDot.replace(".", "-");
}

export function DividendInstrumentBreakdown({
  year,
  months,
  stats,
  amountsVisible,
}: DividendInstrumentBreakdownProps) {
  const { t } = useTranslation("report");
  const instruments = stats.instruments ?? [];
  const month_totals_twd = stats.month_totals_twd ?? {};
  const totals_by_currency = stats.totals_by_currency ?? {};
  const total_twd = stats.total_twd ?? 0;

  const currencyEntries = Object.entries(totals_by_currency);

  const footer =
    instruments.length > 0 ? (
      <>
        {currencyEntries.map(([ccy, byMonth]) => {
          const annualNative = stats.annual_totals_by_currency[ccy] ?? 0;
          return (
            <tr key={`ccy-${ccy}`} style={MONTH_REPORT_FOOTER_ROW_STYLE}>
              <td style={MONTH_REPORT_FOOTER_FIRST_COL_STYLE}>
                {t("dividend.totalNative", { currency: ccy })}
              </td>
              {months.map((mDot) => {
                const mIso = dotToDashMonth(mDot);
                const val = byMonth[mIso] ?? 0;
                return (
                  <td
                    key={mDot}
                    style={{
                      padding: "8px 10px",
                      textAlign: "right",
                      fontVariantNumeric: "tabular-nums",
                      fontWeight: 600,
                      color: val > 0 ? ft.text : ft.textFaint,
                    }}
                  >
                    {val > 0 ? displayMoney(amountsVisible, val, ccy) : "—"}
                  </td>
                );
              })}
              <td
                style={{
                  padding: "8px 10px",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 700,
                  color: ft.text,
                }}
              >
                {displayMoney(amountsVisible, annualNative, ccy)}
              </td>
              <td
                style={{
                  padding: "8px 10px",
                  textAlign: "right",
                  color: ft.textMuted,
                }}
              >
                —
              </td>
            </tr>
          );
        })}
        <tr style={MONTH_REPORT_FOOTER_ROW_STYLE}>
          <td style={MONTH_REPORT_FOOTER_FIRST_COL_STYLE}>
            {t("dividend.totalTwd")}
          </td>
          {months.map((mDot) => {
            const mIso = dotToDashMonth(mDot);
            const val = month_totals_twd[mIso] ?? 0;
            return (
              <td
                key={mDot}
                style={{
                  padding: "10px 10px",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 700,
                  color: val > 0 ? ft.accentPale : ft.textFaint,
                }}
              >
                {val > 0 ? displayMoney(amountsVisible, val, "TWD") : "—"}
              </td>
            );
          })}
          <td
            style={{
              padding: "10px 10px",
              textAlign: "right",
              fontVariantNumeric: "tabular-nums",
              fontWeight: 700,
              color: ft.accentPale,
            }}
          >
            {displayMoney(amountsVisible, total_twd, "TWD")}
          </td>
          <td
            style={{
              padding: "10px 10px",
              textAlign: "right",
              fontWeight: 700,
              color: ft.text,
            }}
          >
            100.0%
          </td>
        </tr>
      </>
    ) : undefined;

  return (
    <>
      <div
        className="hidden md:flex"
        style={{ flexDirection: "column", flex: "0 0 auto" }}
      >
        <MonthReportTableLayout
          description={t("dividend.matrixDesc", { year })}
          firstColumnLabel={t("dividend.matrixFirstCol")}
          months={months}
          trailingColumns={[
            {
              key: "annual_total",
              label: t("dividend.matrixAnnualTotal"),
              minWidth: "100px",
            },
            {
              key: "share",
              label: t("dividend.matrixShare"),
              minWidth: "76px",
            },
          ]}
          autoHeight
          footer={footer}
          isEmpty={instruments.length === 0}
          emptyMessage={t("dividend.matrixEmpty")}
          testId="dividend-instrument-matrix"
        >
          {instruments.map((inst) => (
            <tr
              key={inst.instrument_id}
              style={{ borderBottom: "1px solid var(--ft-hover-wash)" }}
            >
              <td style={MONTH_REPORT_FIRST_COL_STYLE} title={inst.label}>
                <div style={{ fontWeight: 600, color: ft.text }}>
                  {inst.label}
                </div>
                <div style={{ fontSize: "0.7rem", color: ft.textMuted }}>
                  {t("dividend.payoutCount", { count: inst.payout_count })} ·{" "}
                  {inst.drip_twd > 0 && inst.cash_twd > 0
                    ? t("dividend.cashAndDrip")
                    : inst.drip_twd > 0
                      ? t("dividend.dripBadge")
                      : t("dividend.cashBadge")}
                </div>
              </td>
              {months.map((mDot) => {
                const mIso = dotToDashMonth(mDot);
                const val = inst.month_twd[mIso] ?? 0;
                return (
                  <td
                    key={mDot}
                    style={{
                      padding: "10px",
                      textAlign: "right",
                      fontVariantNumeric: "tabular-nums",
                      color: val > 0 ? ft.text : ft.textFaint,
                    }}
                  >
                    {val > 0 ? displayMoney(amountsVisible, val, "TWD") : "—"}
                  </td>
                );
              })}
              <td
                style={{
                  padding: "10px",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: 600,
                  color: ft.text,
                }}
              >
                {displayMoney(amountsVisible, inst.total_twd, "TWD")}
              </td>
              <td
                style={{
                  padding: "10px",
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                  color: ft.textMuted,
                }}
              >
                {inst.share_percent.toFixed(1)}%
              </td>
            </tr>
          ))}
        </MonthReportTableLayout>
      </div>

      <div className="md:hidden" data-testid="dividend-instrument-mobile-cards">
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {instruments.map((inst) => (
            <div
              key={inst.instrument_id}
              className="glass-panel"
              style={{
                padding: "12px",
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
                  gap: "8px",
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    color: ft.text,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {inst.label}
                </span>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: "0.9rem",
                    color: ft.accentPale,
                    fontVariantNumeric: "tabular-nums",
                    flexShrink: 0,
                  }}
                >
                  {displayMoney(amountsVisible, inst.total_twd, "TWD")}
                </span>
              </div>
              <div
                style={{
                  height: 6,
                  borderRadius: 999,
                  background: ft.hoverWash,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${Math.min(100, Math.max(0, inst.share_percent))}%`,
                    background: "var(--ft-accent)",
                    borderRadius: 999,
                  }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "0.75rem",
                  color: ft.textMuted,
                  flexWrap: "wrap",
                  gap: "6px",
                }}
              >
                <span>
                  {t("dividend.shareLabel", {
                    pct: inst.share_percent.toFixed(1),
                    count: inst.payout_count,
                  })}
                  {inst.currency !== "TWD"
                    ? t("dividend.nativeLabel", {
                        amount: displayMoney(
                          amountsVisible,
                          inst.total_native,
                          inst.currency,
                        ),
                      })
                    : ""}
                </span>
                <span>
                  {t("dividend.cashDripPair", {
                    cash: displayMoney(amountsVisible, inst.cash_twd, "TWD"),
                    drip: displayMoney(amountsVisible, inst.drip_twd, "TWD"),
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
