import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { displayMoney } from "@/shared/lib/displayMoney";
import { useAmountsVisible } from "@/shared/lib/useAmountsVisible";
import type { DividendYearStatsResponse } from "@/shared/lib/useYearStatsQuery";
import {
  buildMonthlyDividendSeries,
  computeDividendCoverage,
} from "@/shared/model/finance/dividendReport";
import { BlockBusy, PartialLoadBars } from "@/shared/ui/partialLoad";
import { ft } from "@/shared/ui/tokens";
import { DividendCalendarChart } from "./DividendCalendarChart";
import { DividendCoverageCard } from "./DividendCoverageCard";
import { DividendInstrumentBreakdown } from "./DividendInstrumentBreakdown";

export interface DividendReportPanelProps {
  year: number;
  months: string[];
  stats: DividendYearStatsResponse;
  loading: boolean;
  error: string | null;
  yearExpenseMonths: ReadonlyArray<{ expense_twd: number }>;
  retirementMonthlyExpenseTwd: number | null;
  currentYear?: number;
  currentMonth?: number;
}

export function DividendReportPanel({
  year,
  months,
  stats,
  loading,
  error,
  yearExpenseMonths,
  retirementMonthlyExpenseTwd,
  currentYear = new Date().getFullYear(),
  currentMonth = new Date().getMonth() + 1,
}: DividendReportPanelProps) {
  const { t } = useTranslation("report");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const amountsVisible = useAmountsVisible();

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset month filter when year changes
  useEffect(() => {
    setSelectedMonth(null);
  }, [year]);

  const series = useMemo(
    () => buildMonthlyDividendSeries(year, stats),
    [year, stats],
  );
  const coverage = useMemo(
    () =>
      computeDividendCoverage({
        stats,
        yearExpenseMonths,
        retirementMonthlyExpenseTwd,
        currentYear,
        currentMonth,
      }),
    [
      stats,
      yearExpenseMonths,
      retirementMonthlyExpenseTwd,
      currentYear,
      currentMonth,
    ],
  );

  const filteredItems = useMemo(() => {
    const items = stats.items ?? [];
    if (!selectedMonth) return items;
    return items.filter((item) => item.month === selectedMonth);
  }, [stats.items, selectedMonth]);

  const payoutCount = stats.payout_count ?? 0;
  const isCold = loading && payoutCount === 0;
  if (isCold) {
    return (
      <PartialLoadBars rows={6} minHeight={280} label={t("dividend.loading")} />
    );
  }

  const nativeEntries = Object.entries(stats.annual_totals_by_currency ?? {});

  return (
    <BlockBusy
      busy={loading}
      label={t("dividend.loading")}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        minHeight: 0,
      }}
    >
      {error ? (
        <p
          role="alert"
          aria-live="assertive"
          style={{
            textAlign: "center",
            margin: 0,
            padding: "0.5rem 0.75rem",
            fontSize: "0.85rem",
            borderRadius: "6px",
            background: "var(--ft-surface-raised)",
            color: "var(--ft-danger)",
          }}
        >
          {error}
        </p>
      ) : null}

      {payoutCount === 0 && error ? null : payoutCount === 0 ? (
        <div
          className="glass-panel"
          style={{
            padding: "2rem 1.25rem",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "1rem",
              fontWeight: 600,
              color: ft.text,
            }}
          >
            {t("dividend.emptyTitle", { year })}
          </p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: ft.textMuted }}>
            {t("dividend.emptyHint")}
          </p>
        </div>
      ) : (
        <>
          <section
            aria-label={t("dividend.summaryAria")}
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 200px), 1fr))",
              gap: "10px",
            }}
          >
            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {t("dividend.totalAnnual")}
              </div>
              <div
                style={{
                  fontSize: "1.15rem",
                  fontWeight: 700,
                  color: ft.accentPale,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {displayMoney(amountsVisible, stats.total_twd, "TWD")}
              </div>
              {nativeEntries.length > 0 ? (
                <div
                  style={{
                    fontSize: "0.72rem",
                    color: ft.textMuted,
                    marginTop: 4,
                  }}
                >
                  {nativeEntries
                    .map(([ccy, amt]) => displayMoney(amountsVisible, amt, ccy))
                    .join(" · ")}
                </div>
              ) : null}
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {t("dividend.monthlyAvg")}
              </div>
              <div
                style={{
                  fontSize: "1.15rem",
                  fontWeight: 700,
                  color: ft.text,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {displayMoney(
                  amountsVisible,
                  coverage.annualizedMonthlyTwd,
                  "TWD",
                )}
              </div>
              <div
                style={{
                  fontSize: "0.72rem",
                  color: ft.textMuted,
                  marginTop: 4,
                }}
              >
                {coverage.ytdMonthCount !== null &&
                coverage.ytdMonthlyTwd !== null
                  ? t("dividend.ytdHint", {
                      months: coverage.ytdMonthCount,
                      avg: displayMoney(
                        amountsVisible,
                        coverage.ytdMonthlyTwd,
                        "TWD",
                      ),
                    })
                  : t("dividend.fullYearHint")}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {t("dividend.cashVsDrip")}
              </div>
              <div
                style={{
                  fontSize: "0.95rem",
                  fontWeight: 700,
                  color: ft.text,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {t("dividend.cashLabel", {
                  amount: displayMoney(amountsVisible, stats.cash_twd, "TWD"),
                })}
              </div>
              <div
                style={{
                  fontSize: "0.75rem",
                  color: ft.success,
                  marginTop: 4,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {t("dividend.dripLabel", {
                  amount: displayMoney(amountsVisible, stats.drip_twd, "TWD"),
                })}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: "12px 14px" }}>
              <div style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                {t("dividend.countAndPeak")}
              </div>
              <div
                style={{
                  fontSize: "1.15rem",
                  fontWeight: 700,
                  color: ft.text,
                  marginTop: 4,
                }}
              >
                {t("dividend.countValue", { count: stats.payout_count })}
              </div>
              <div
                style={{
                  fontSize: "0.72rem",
                  color: ft.textMuted,
                  marginTop: 4,
                }}
              >
                {coverage.peakMonth
                  ? t("dividend.peakLabel", {
                      month: t("table.monthHeader", {
                        month: coverage.peakMonth.monthIndex,
                      }),
                      amount: displayMoney(
                        amountsVisible,
                        coverage.peakMonth.amountTwd,
                        "TWD",
                      ),
                    })
                  : "—"}
              </div>
            </div>
          </section>

          <DividendCoverageCard
            coverage={coverage}
            amountsVisible={amountsVisible}
          />

          <DividendCalendarChart
            year={year}
            series={series}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            amountsVisible={amountsVisible}
          />

          <DividendInstrumentBreakdown
            year={year}
            months={months}
            stats={stats}
            amountsVisible={amountsVisible}
          />

          <section
            className="glass-panel"
            aria-label={t("dividend.detailsAria")}
            style={{
              padding: "1rem",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: "0.95rem",
                  fontWeight: 600,
                  color: ft.text,
                }}
              >
                {selectedMonth
                  ? t("dividend.detailsTitleMonth", {
                      month: selectedMonth,
                      count: filteredItems.length,
                    })
                  : t("dividend.detailsTitle", {
                      count: filteredItems.length,
                    })}
              </h3>
              {selectedMonth ? (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(null)}
                  style={{
                    padding: "6px 12px",
                    minHeight: 36,
                    borderRadius: ft.radiusSm,
                    border: `1px solid ${ft.borderMuted}`,
                    background: "transparent",
                    color: ft.accentText,
                    cursor: "pointer",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                  }}
                >
                  {t("dividend.allMonths")}
                </button>
              ) : null}
            </div>

            {filteredItems.length === 0 ? (
              <p
                style={{ margin: 0, fontSize: "0.85rem", color: ft.textMuted }}
              >
                {t("dividend.noItemsMonth")}
              </p>
            ) : (
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {filteredItems.map((item) => (
                  <li
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      padding: "10px 12px",
                      borderRadius: ft.radiusMd,
                      border: `1px solid ${ft.borderSubtle}`,
                      background: ft.glassBg,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.75rem",
                            color: ft.textMuted,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {item.date}
                        </span>
                        <span
                          style={{
                            fontWeight: 600,
                            fontSize: "0.88rem",
                            color: ft.text,
                          }}
                        >
                          {item.instrument_label}
                        </span>
                        <span
                          style={{
                            fontSize: "0.7rem",
                            padding: "2px 6px",
                            borderRadius: ft.radiusSm,
                            background: item.is_drip
                              ? ft.hoverWash
                              : ft.accentSoft,
                            color: item.is_drip ? ft.success : ft.accentText,
                            fontWeight: 600,
                          }}
                        >
                          {item.is_drip
                            ? t("dividend.dripBadge")
                            : t("dividend.cashBadge")}
                        </span>
                      </div>
                      {item.description ? (
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: ft.textMuted,
                            marginTop: "2px",
                          }}
                        >
                          {item.description}
                        </div>
                      ) : null}
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: "0.9rem",
                          color: ft.text,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {displayMoney(amountsVisible, item.amount_twd, "TWD")}
                      </div>
                      {item.currency !== "TWD" ? (
                        <div
                          style={{
                            fontSize: "0.72rem",
                            color: ft.textMuted,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {displayMoney(
                            amountsVisible,
                            item.amount_native,
                            item.currency,
                            { decimals: true },
                          )}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </BlockBusy>
  );
}
