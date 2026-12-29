import { type CSSProperties, Fragment, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import type { CategoryItem } from "@/shared/model/finance/types";
import { groupMonthTotal } from "../lib/groupMonthTotal";
import { monthReportSummary } from "../lib/monthReportSummary";
import type {
  DualSavingsBreakdown,
  DualSavingsContext,
  GroupConfig,
} from "../report.types";
import {
  MONTH_REPORT_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_ROW_STYLE,
  MonthReportTableLayout,
} from "./MonthReportTableLayout";

function formatSavingsTooltip(
  breakdown: DualSavingsBreakdown,
  t: ReturnType<typeof useTranslation<"report">>["t"],
): string {
  const pensionBadge =
    breakdown.voluntaryPensionSource === "retirement_plan"
      ? t("savings.pensionEstimated")
      : "";
  return [
    `${t("savings.cashRetention")}: ${formatMoney(breakdown.cashRetentionTwd, "TWD", { signed: true })}`,
    `${t("savings.investNet")}: ${formatMoney(breakdown.investNetTwd, "TWD", { signed: true })}`,
    `${t("savings.mortgagePrincipal")}: ${formatMoney(breakdown.mortgagePrincipalTwd, "TWD")}`,
    `${t("savings.voluntaryPension")}${pensionBadge}: ${formatMoney(breakdown.voluntaryPensionTwd, "TWD")}`,
  ].join("\n");
}

interface LedgerTableProps {
  groupsConfig: GroupConfig[];
  /** 當前報表年份的 12 個月 key（如 `2026.01`） */
  months: string[];
  projections: Record<string, Record<string, number>>;
  categories: CategoryItem[];
  dualSavingsContext?: DualSavingsContext;
  /** 目前展開的分群（groupName）；空＝全收合 */
  expandedGroupKeys?: ReadonlySet<string>;
  onToggleGroup?: (groupName: string) => void;
  expandCollapseLabel?: string;
  onExpandCollapseAll?: () => void;
  expandCollapseDisabled?: boolean;
}

export default function LedgerTable({
  groupsConfig,
  months,
  projections,
  categories,
  dualSavingsContext,
  expandedGroupKeys = new Set(),
  onToggleGroup,
  expandCollapseLabel,
  onExpandCollapseAll,
  expandCollapseDisabled = false,
}: LedgerTableProps) {
  const { t } = useTranslation("report");
  const footerRowHeightPx = 42;
  const footerSticky = (rowsFromBottom: number) => ({
    bottom: rowsFromBottom * footerRowHeightPx,
  });

  const footerAmountCellStyle = (
    color: string,
    rowsFromBottom: number,
  ): CSSProperties => ({
    padding: "10px 12px",
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
    fontWeight: 700,
    color,
    borderRight: "1px solid var(--ft-hover-wash)",
    position: "sticky",
    ...footerSticky(rowsFromBottom),
    backgroundColor: "var(--ft-surface)",
    zIndex: 10,
  });

  const footerLabelStyle = (rowsFromBottom: number) => ({
    ...MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
    ...footerSticky(rowsFromBottom),
  });

  const signedColor = (val: number) =>
    val > 0
      ? "var(--ft-success)"
      : val < 0
        ? "var(--ft-danger-rose)"
        : "var(--ft-text-faint)";

  const monthSummaries = months.map((month) => ({
    month,
    ...monthReportSummary(
      groupsConfig,
      projections[month] || {},
      dualSavingsContext,
      month,
    ),
  }));

  const footerContent = (
    <>
      <tr
        data-testid="month-report-month-totals"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(5)}>{t("table.netBalance")}</td>
        {monthSummaries.map(({ month, netBalance }) => (
          <td
            key={month}
            style={footerAmountCellStyle(signedColor(netBalance), 5)}
          >
            {netBalance === 0 ? "-" : formatMoney(netBalance, "TWD")}
          </td>
        ))}
      </tr>
      <tr
        data-testid="month-report-month-income"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(4)}>{t("table.totalIncome")}</td>
        {monthSummaries.map(({ month, totalIncome }) => (
          <td
            key={month}
            style={footerAmountCellStyle(
              totalIncome > 0 ? "var(--ft-success)" : "var(--ft-text-faint)",
              4,
            )}
          >
            {totalIncome === 0 ? "-" : formatMoney(totalIncome, "TWD")}
          </td>
        ))}
      </tr>
      <tr
        data-testid="month-report-month-expense"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(3)}>{t("table.totalExpense")}</td>
        {monthSummaries.map(({ month, totalExpense }) => (
          <td
            key={month}
            style={footerAmountCellStyle(
              totalExpense > 0
                ? "var(--ft-danger-rose)"
                : "var(--ft-text-faint)",
              3,
            )}
          >
            {totalExpense === 0 ? "-" : formatMoney(totalExpense, "TWD")}
          </td>
        ))}
      </tr>
      <tr
        data-testid="month-report-month-broad-savings"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(2)}>{t("table.broadSavingsRate")}</td>
        {monthSummaries.map(({ month, broadSavingsRate, savingsBreakdown }) => (
          <td
            key={month}
            title={formatSavingsTooltip(savingsBreakdown, t)}
            style={footerAmountCellStyle("var(--ft-text-secondary)", 2)}
          >
            {broadSavingsRate === null
              ? "-"
              : `${broadSavingsRate.toFixed(1)}%`}
          </td>
        ))}
      </tr>
      <tr
        data-testid="month-report-month-liquidity-savings"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(1)}>{t("table.liquiditySavingsRate")}</td>
        {monthSummaries.map(
          ({ month, liquiditySavingsRate, savingsBreakdown }) => (
            <td
              key={month}
              title={formatSavingsTooltip(savingsBreakdown, t)}
              style={footerAmountCellStyle("var(--ft-text-secondary)", 1)}
            >
              {liquiditySavingsRate === null
                ? "-"
                : `${liquiditySavingsRate.toFixed(1)}%`}
            </td>
          ),
        )}
      </tr>
      <tr
        data-testid="month-report-month-invest-pnl"
        style={MONTH_REPORT_FOOTER_ROW_STYLE}
      >
        <td style={footerLabelStyle(0)}>{t("table.investmentPnl")}</td>
        {monthSummaries.map(({ month, investmentPnl }) => (
          <td
            key={month}
            style={footerAmountCellStyle(signedColor(investmentPnl), 0)}
          >
            {investmentPnl === 0 ? "-" : formatMoney(investmentPnl, "TWD")}
          </td>
        ))}
      </tr>
    </>
  );

  const showExpand = expandCollapseLabel != null && onExpandCollapseAll != null;

  const expandButton = showExpand ? (
    <button
      type="button"
      className="ft-ledger-toolbar-btn"
      data-testid="month-report-expand-all"
      aria-label={expandCollapseLabel}
      disabled={expandCollapseDisabled}
      onClick={onExpandCollapseAll}
      style={{
        background: "var(--ft-hover-wash)",
        border: "1px solid var(--ft-border)",
        color: "var(--ft-text-secondary)",
        fontSize: "0.75rem",
        minHeight: "26px",
        padding: "2px 8px",
        opacity: expandCollapseDisabled ? 0.45 : 1,
        cursor: expandCollapseDisabled ? "not-allowed" : "pointer",
        flexShrink: 0,
      }}
    >
      {expandCollapseLabel}
    </button>
  ) : undefined;

  return (
    <MonthReportTableLayout
      description={t("table.description")}
      firstColumnLabel={t("table.firstCol")}
      months={months}
      footer={footerContent}
      headerAction={expandButton}
    >
      {groupsConfig.map((group) => {
        const expanded = expandedGroupKeys.has(group.groupName);
        const leafRows = group.subGroups.filter((s) => !s.isSummary);

        const onGroupActivate = () => {
          onToggleGroup?.(group.groupName);
        };

        const onGroupKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onGroupActivate();
          }
        };

        return (
          <Fragment key={group.groupName}>
            {!group.hideHeader && (
              <tr
                data-testid="month-report-group-row"
                data-group-name={group.groupName}
                aria-expanded={expanded}
                tabIndex={0}
                onClick={onGroupActivate}
                onKeyDown={onGroupKeyDown}
                style={{
                  backgroundColor: "var(--ft-hover-wash)",
                  cursor: onToggleGroup ? "pointer" : "default",
                }}
              >
                <td
                  style={{
                    ...MONTH_REPORT_FIRST_COL_STYLE,
                    fontWeight: "bold",
                    color: "var(--ft-accent)",
                    fontSize: "0.8rem",
                    letterSpacing: "0.05em",
                    borderBottom: "1px solid var(--ft-hover-wash)",
                  }}
                >
                  <span aria-hidden="true" style={{ marginRight: "6px" }}>
                    {expanded ? "▼" : "▶"}
                  </span>
                  {group.groupName}
                  {group.groupName.includes("投資") && (
                    <span
                      style={{
                        marginLeft: "8px",
                        fontWeight: 400,
                        color: "var(--ft-text-muted)",
                        fontSize: "0.7rem",
                        letterSpacing: 0,
                      }}
                    >
                      {t("table.investNote")}
                    </span>
                  )}
                </td>
                {months.map((month) => {
                  const monthData = projections[month] || {};
                  const val = groupMonthTotal(group, monthData);
                  return (
                    <td
                      key={month}
                      style={{
                        padding: "8px 12px",
                        textAlign: "right",
                        fontVariantNumeric: "tabular-nums",
                        fontWeight: 600,
                        color:
                          val > 0
                            ? "var(--ft-success)"
                            : val < 0
                              ? "var(--ft-danger-rose)"
                              : "var(--ft-text-faint)",
                        borderBottom: "1px solid var(--ft-hover-wash)",
                        borderRight: "1px solid var(--ft-hover-wash)",
                      }}
                    >
                      {val === 0 ? "-" : formatMoney(val, "TWD")}
                    </td>
                  );
                })}
              </tr>
            )}

            {(group.hideHeader || expanded) &&
              leafRows.map((sub) => {
                const isHighlightRow =
                  sub.name.startsWith("**") ||
                  ["淨收入", "可動用活期"].includes(sub.name);

                return (
                  <tr
                    key={sub.id}
                    style={{
                      borderBottom: "1px solid var(--ft-hover-wash)",
                      backgroundColor: "transparent",
                      fontWeight: "normal",
                    }}
                  >
                    <td
                      style={{
                        ...MONTH_REPORT_FIRST_COL_STYLE,
                        color: isHighlightRow
                          ? "var(--ft-accent)"
                          : "var(--ft-text-dim)",
                      }}
                    >
                      {sub.name}
                    </td>

                    {months.map((month) => {
                      const monthData = projections[month] || {};
                      const val = monthData[sub.id] || 0;

                      const targetCategory = categories.find(
                        (c) => c.id === sub.id,
                      );
                      const isInflow = targetCategory
                        ? targetCategory.type === "income"
                        : false;
                      const displayVal = !isInflow ? Math.abs(val) : val;

                      return (
                        <td
                          key={month}
                          style={{
                            padding: "10px 12px",
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                            color: isHighlightRow
                              ? "var(--ft-accent)"
                              : val > 0
                                ? "var(--ft-success)"
                                : val < 0
                                  ? "var(--ft-danger-rose)"
                                  : "var(--ft-text-faint)",
                            borderRight: "1px solid var(--ft-hover-wash)",
                          }}
                        >
                          {val === 0 ? "-" : formatMoney(displayVal, "TWD")}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
          </Fragment>
        );
      })}
    </MonthReportTableLayout>
  );
}
