import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BlockBusy, PartialLoadBars } from "@/shared/ui/partialLoad";
import type { MonthReportWorkspace } from "../hooks/useMonthReportWorkspace";
import { BillPaymentStatsSection } from "./BillPaymentStatsSection";
import { DividendReportPanel } from "./DividendReportPanel";
import InvestmentStatsTable from "./InvestmentStatsTable";
import LedgerTable from "./LedgerTable";
import MobileBankCards from "./MobileBankCards";
import MobileInvestCards from "./MobileInvestCards";
import MobileLedgerCards from "./MobileLedgerCards";
import { MonthCashflowDashboard } from "./MonthCashflowDashboard";
import { NetWorthHistoryPanel } from "./NetWorthHistoryPanel";
import SpendCalendarGrid from "./SpendCalendarGrid";

export type MonthReportTab =
  "ledger" | "investment" | "dividend" | "net-worth" | "bank" | "calendar";

const LEDGER_STATS_BANNER_STYLE = {
  textAlign: "center" as const,
  margin: 0,
  marginBottom: "0.5rem",
  padding: "0.5rem 0.75rem",
  fontSize: "0.85rem",
  borderRadius: "6px",
  background: "var(--ft-surface-raised)",
};

interface MonthReportTabPanelsProps {
  activeTab: MonthReportTab;
  workspace: MonthReportWorkspace;
}

export function MonthReportTabPanels({
  activeTab,
  workspace,
}: MonthReportTabPanelsProps) {
  const { t } = useTranslation("report");
  const {
    reportYear,
    months,
    dynamicGroupsConfig,
    projections,
    statsLoading,
    statsError,
    expandedGroupKeys,
    toggleGroup,
    categories,
    investRows,
    investmentTotalsByCurrency,
    investmentSellTotalsByCurrency,
    investmentNetTotalsByCurrency,
    investStatsLoading,
    investStatsError,
    dividendYearStats,
    dividendStatsLoading,
    dividendStatsError,
    yearExpenseMonths,
    retirementMonthlyExpenseTwd,
    bankBillPayments,
    banks,
    expandCollapseLabel,
    onExpandCollapseAll,
    expandCollapseDisabled,
    dualSavingsContext,
  } = workspace;

  const [selectedMonth, setSelectedMonth] = useState<string | undefined>(
    undefined,
  );

  let hasProjections = false;
  for (const _key in projections) {
    hasProjections = true;
    break;
  }
  const ledgerCold = statsLoading && !hasProjections;
  const investCold = investStatsLoading && investRows.length === 0;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns:
          activeTab === "calendar" || activeTab === "net-worth"
            ? "1fr"
            : "repeat(auto-fit, minmax(min(100%, 450px), 1fr))",
        gap: "1rem",
        flex: 1,
        minHeight: 0,
      }}
    >
      {activeTab === "ledger" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
            gap: "1rem",
          }}
          aria-busy={statsLoading || undefined}
        >
          {statsError && !hasProjections ? (
            <p
              role="alert"
              aria-live="assertive"
              style={{
                ...LEDGER_STATS_BANNER_STYLE,
                color: "var(--ft-danger)",
                margin: "1rem 0",
              }}
            >
              {statsError}
            </p>
          ) : null}
          {ledgerCold ? (
            <PartialLoadBars
              rows={8}
              minHeight={360}
              label={t("tabs.ledger")}
            />
          ) : hasProjections || !statsError ? (
            <BlockBusy
              busy={statsLoading}
              label={t("tabs.ledger")}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
                gap: "1rem",
              }}
            >
              {statsError ? (
                <p
                  role="alert"
                  aria-live="assertive"
                  style={{
                    ...LEDGER_STATS_BANNER_STYLE,
                    color: "var(--ft-danger)",
                  }}
                >
                  {statsError}
                </p>
              ) : null}
              <MonthCashflowDashboard
                months={months}
                projections={projections}
                groupsConfig={dynamicGroupsConfig}
                dualSavingsContext={dualSavingsContext}
                reportYear={reportYear}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
              />
              <div
                className="hidden md:flex"
                style={{
                  flex: "1 1 0%",
                  minHeight: 0,
                  flexDirection: "column",
                }}
              >
                <LedgerTable
                  groupsConfig={dynamicGroupsConfig}
                  months={months}
                  projections={projections}
                  categories={categories}
                  dualSavingsContext={dualSavingsContext}
                  expandedGroupKeys={expandedGroupKeys}
                  onToggleGroup={toggleGroup}
                  expandCollapseLabel={expandCollapseLabel}
                  onExpandCollapseAll={onExpandCollapseAll}
                  expandCollapseDisabled={expandCollapseDisabled}
                />
              </div>
              <div
                className="block md:hidden"
                style={{
                  flex: "1 1 0%",
                  minHeight: 0,
                  overflowY: "auto",
                  WebkitOverflowScrolling: "touch",
                }}
              >
                <MobileLedgerCards
                  groupsConfig={dynamicGroupsConfig}
                  months={months}
                  projections={projections}
                  categories={categories}
                  dualSavingsContext={dualSavingsContext}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                />
              </div>
            </BlockBusy>
          ) : null}
        </div>
      )}

      {activeTab === "investment" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
          }}
          aria-busy={investStatsLoading || undefined}
        >
          {investStatsError ? (
            <p
              role="alert"
              aria-live="assertive"
              style={{
                ...LEDGER_STATS_BANNER_STYLE,
                color: "var(--ft-danger)",
              }}
            >
              {investStatsError}
            </p>
          ) : null}
          {investCold ? (
            <PartialLoadBars
              rows={6}
              minHeight={280}
              label={t("tabs.investment")}
            />
          ) : (
            <BlockBusy
              busy={investStatsLoading}
              label={t("tabs.investment")}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
              }}
            >
              <div
                className="hidden md:flex"
                style={{
                  flex: "1 1 0%",
                  minHeight: 0,
                  flexDirection: "column",
                }}
              >
                <InvestmentStatsTable
                  months={months}
                  rows={investRows}
                  totalsByCurrency={investmentTotalsByCurrency}
                  sellTotalsByCurrency={investmentSellTotalsByCurrency}
                  netTotalsByCurrency={investmentNetTotalsByCurrency}
                />
              </div>
              <div
                className="block md:hidden"
                style={{
                  flex: "1 1 0%",
                  minHeight: 0,
                  overflowY: "auto",
                  WebkitOverflowScrolling: "touch",
                }}
              >
                <MobileInvestCards
                  months={months}
                  rows={investRows}
                  totalsByCurrency={investmentTotalsByCurrency}
                  sellTotalsByCurrency={investmentSellTotalsByCurrency}
                  netTotalsByCurrency={investmentNetTotalsByCurrency}
                />
              </div>
            </BlockBusy>
          )}
        </div>
      )}

      {activeTab === "dividend" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <DividendReportPanel
            year={reportYear}
            months={months}
            stats={dividendYearStats}
            loading={dividendStatsLoading}
            error={dividendStatsError}
            yearExpenseMonths={yearExpenseMonths}
            retirementMonthlyExpenseTwd={retirementMonthlyExpenseTwd}
          />
        </div>
      )}

      {activeTab === "net-worth" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
            overflowY: "auto",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <NetWorthHistoryPanel />
        </div>
      )}

      {activeTab === "bank" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
          }}
        >
          <div
            className="hidden md:flex"
            style={{
              flex: "1 1 0%",
              minHeight: 0,
              flexDirection: "column",
            }}
          >
            <BillPaymentStatsSection
              bankBillPayments={bankBillPayments}
              banks={banks}
              months={months}
            />
          </div>
          <div
            className="block md:hidden"
            style={{
              height: "100%",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
            }}
          >
            <MobileBankCards
              months={months}
              bankBillPayments={bankBillPayments}
              banks={banks}
            />
          </div>
        </div>
      )}

      {activeTab === "calendar" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            height: "100%",
          }}
        >
          <SpendCalendarGrid reportYear={reportYear} />
        </div>
      )}
    </div>
  );
}
