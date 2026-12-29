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
                合計（{ccy} 原幣）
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
            年度總計（TWD 折合）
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
          description={`${year} 年各標的配息月度矩陣（TWD 折合；依年度總額由高至低排序）`}
          firstColumnLabel="投資標的"
          months={months}
          trailingColumns={[
            { key: "annual_total", label: "年度合計", minWidth: "100px" },
            { key: "share", label: "佔比", minWidth: "76px" },
          ]}
          autoHeight
          footer={footer}
          isEmpty={instruments.length === 0}
          emptyMessage="本年度尚無標的配息資料"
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
                  {inst.payout_count} 筆 ·{" "}
                  {inst.drip_twd > 0 && inst.cash_twd > 0
                    ? "現金＋再投資"
                    : inst.drip_twd > 0
                      ? "再投資"
                      : "現金"}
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
                  佔比 {inst.share_percent.toFixed(1)}% · {inst.payout_count} 筆
                  {inst.currency !== "TWD"
                    ? ` · 原幣 ${displayMoney(amountsVisible, inst.total_native, inst.currency)}`
                    : ""}
                </span>
                <span>
                  現金 {displayMoney(amountsVisible, inst.cash_twd, "TWD")} /
                  再投資 {displayMoney(amountsVisible, inst.drip_twd, "TWD")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
