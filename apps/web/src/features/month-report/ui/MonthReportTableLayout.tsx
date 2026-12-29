import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

export const MONTH_REPORT_FIRST_COL_WIDTH = 240;

export const MONTH_REPORT_FIRST_COL_STYLE: CSSProperties = {
  position: "sticky",
  left: 0,
  width: MONTH_REPORT_FIRST_COL_WIDTH,
  minWidth: MONTH_REPORT_FIRST_COL_WIDTH,
  maxWidth: MONTH_REPORT_FIRST_COL_WIDTH,
  backgroundColor: "var(--ft-surface)",
  borderRight: "1px solid var(--ft-hover-wash)",
  zIndex: 5,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  padding: "10px 12px",
};

export const MONTH_REPORT_FOOTER_ROW_STYLE: CSSProperties = {
  borderTop: "2px solid var(--ft-glass-border)",
  backgroundColor: "var(--ft-surface)",
};

export const MONTH_REPORT_FOOTER_FIRST_COL_STYLE: CSSProperties = {
  ...MONTH_REPORT_FIRST_COL_STYLE,
  fontWeight: 600,
  color: "var(--ft-text-secondary)",
  bottom: 0,
  zIndex: 20,
};

export interface MonthReportTrailingColumn {
  key: string;
  label: string;
  minWidth?: string;
}

export interface MonthReportTableLayoutProps {
  description: string;
  firstColumnLabel: string;
  months: string[];
  trailingColumns?: MonthReportTrailingColumn[];
  autoHeight?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  emptyMessage?: string;
  isEmpty?: boolean;
  testId?: string;
  headerAction?: ReactNode;
}

export function MonthReportTableLayout({
  description,
  firstColumnLabel,
  months,
  trailingColumns,
  autoHeight = false,
  children,
  footer,
  emptyMessage,
  isEmpty = false,
  testId,
  headerAction,
}: MonthReportTableLayoutProps) {
  const { t } = useTranslation("report");
  return (
    <div
      className="glass-panel"
      data-testid={testId}
      style={{
        padding: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
        flex: autoHeight ? "0 0 auto" : "1 1 0%",
        minHeight: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: "0.75rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {description}
        </p>
        {headerAction}
      </div>

      {isEmpty ? (
        <p
          data-testid={testId ? `${testId}-empty` : undefined}
          style={{
            margin: 0,
            fontSize: "0.85rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {emptyMessage}
        </p>
      ) : (
        <div
          style={{
            flex: autoHeight ? "0 0 auto" : "1 1 0%",
            minHeight: 0,
            overflowX: "auto",
            overflowY: "auto",
            border: "1px solid var(--ft-border)",
            borderRadius: "8px",
          }}
        >
          <table
            style={{
              width: "100%",
              tableLayout: "fixed",
              borderCollapse: "collapse",
              color: "var(--ft-text-secondary)",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: "2px solid var(--ft-glass-border)",
                  backgroundColor: "var(--ft-surface)",
                }}
              >
                <th
                  style={{
                    textAlign: "left",
                    padding: "12px",
                    width: MONTH_REPORT_FIRST_COL_WIDTH,
                    minWidth: MONTH_REPORT_FIRST_COL_WIDTH,
                    maxWidth: MONTH_REPORT_FIRST_COL_WIDTH,
                    position: "sticky",
                    left: 0,
                    top: 0,
                    backgroundColor: "var(--ft-surface)",
                    zIndex: 20,
                  }}
                >
                  {firstColumnLabel}
                </th>
                {months.map((m) => (
                  <th
                    key={m}
                    style={{
                      textAlign: "right",
                      padding: "12px",
                      minWidth: "90px",
                      position: "sticky",
                      top: 0,
                      backgroundColor: "var(--ft-surface)",
                      zIndex: 10,
                    }}
                  >
                    {t("table.monthHeader", { month: m.split(".")[1] })}
                  </th>
                ))}
                {trailingColumns?.map((col) => (
                  <th
                    key={col.key}
                    style={{
                      textAlign: "right",
                      padding: "12px",
                      minWidth: col.minWidth ?? "90px",
                      position: "sticky",
                      top: 0,
                      backgroundColor: "var(--ft-surface)",
                      zIndex: 10,
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{children}</tbody>
            {footer && <tfoot>{footer}</tfoot>}
          </table>
        </div>
      )}
    </div>
  );
}
