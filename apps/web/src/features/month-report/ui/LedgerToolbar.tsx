import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";

interface LedgerToolbarProps {
  onExportCSV: () => void;
  onOpenRates?: () => void;
  onOpenSettings?: () => void;
  onClose?: () => void;
  /** report：僅匯出＋關閉；page：完整工具列 */
  variant?: "page" | "report";
  /** 月度統計年份（有傳才顯示切換器） */
  reportYear?: number;
  onReportYearChange?: (year: number) => void;
  /** 全部展開／全部收合（標題區） */
  expandCollapseLabel?: string;
  onExpandCollapseAll?: () => void;
  expandCollapseDisabled?: boolean;
}

const yearBtnStyle: CSSProperties = {
  padding: "4px 8px",
  background: "var(--ft-accent-soft)",
  border: "1px solid var(--ft-accent-soft)",
  color: "var(--ft-accent-text)",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "0.85rem",
  fontWeight: 600,
  minWidth: "32px",
  minHeight: "32px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const expandBtnStyle: CSSProperties = {
  background: "var(--ft-accent-soft)",
  border: "1px solid var(--ft-accent-border)",
  color: "var(--ft-accent-text)",
  fontWeight: 600,
};

export default function LedgerToolbar({
  onExportCSV,
  onOpenRates,
  onOpenSettings,
  onClose,
  variant = "page",
  reportYear,
  onReportYearChange,
  expandCollapseLabel,
  onExpandCollapseAll,
  expandCollapseDisabled = false,
}: LedgerToolbarProps) {
  const { t } = useTranslation("report");
  const showExpand = expandCollapseLabel != null && onExpandCollapseAll != null;

  return (
    <div className="glass-panel ft-ledger-toolbar">
      {variant === "report" ? (
        <>
          {/* 頂部標題列（手機版獨立一行，桌面版與年份並排） */}
          <div className="ft-ledger-toolbar__header">
            <span
              style={{
                fontWeight: 700,
                color: "var(--ft-accent-text)",
                fontSize: "1.05rem",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              {t("toolbar.title")}
            </span>

            {/* 手機版關閉按鈕置於右上角 */}
            {onClose && (
              <div className="block md:hidden">
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  onClick={onClose}
                  style={{
                    background: "var(--ft-danger-soft)",
                    border: "1px solid var(--ft-danger-text)",
                    color: "var(--ft-danger-pale)",
                  }}
                >
                  {t("toolbar.close")}
                </button>
              </div>
            )}
          </div>

          {/* 控制與操作列 */}
          <div className="ft-ledger-toolbar__controls">
            {reportYear != null && onReportYearChange && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  onClick={() => onReportYearChange(reportYear - 1)}
                  style={yearBtnStyle}
                  aria-label={t("toolbar.prevYear")}
                  title={t("toolbar.prevYear")}
                >
                  ‹
                </button>
                <span
                  style={{
                    minWidth: "4.5rem",
                    textAlign: "center",
                    fontWeight: 700,
                    color: "var(--ft-text)",
                    fontSize: "0.95rem",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {t("toolbar.yearLabel", { year: reportYear })}
                </span>
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  onClick={() => onReportYearChange(reportYear + 1)}
                  style={yearBtnStyle}
                  aria-label={t("toolbar.nextYear")}
                  title={t("toolbar.nextYear")}
                >
                  ›
                </button>
              </div>
            )}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                flexWrap: "wrap",
              }}
            >
              {showExpand && (
                <div className="hidden md:block">
                  <button
                    type="button"
                    className="ft-ledger-toolbar-btn"
                    data-testid="month-report-expand-all"
                    aria-label={expandCollapseLabel}
                    disabled={expandCollapseDisabled}
                    onClick={onExpandCollapseAll}
                    style={{
                      ...expandBtnStyle,
                      opacity: expandCollapseDisabled ? 0.45 : 1,
                      cursor: expandCollapseDisabled
                        ? "not-allowed"
                        : "pointer",
                    }}
                  >
                    {expandCollapseLabel}
                  </button>
                </div>
              )}

              <button
                type="button"
                className="ft-ledger-toolbar-btn"
                onClick={onExportCSV}
                style={{
                  background: "var(--ft-accent-soft)",
                  border: "1px solid var(--ft-accent-strong)",
                  color: "var(--ft-accent)",
                }}
              >
                {t("toolbar.exportCsv")}
              </button>

              {/* 桌面版關閉按鈕 */}
              {onClose && (
                <div className="hidden md:block">
                  <button
                    type="button"
                    className="ft-ledger-toolbar-btn"
                    onClick={onClose}
                    style={{
                      background: "var(--ft-danger-soft)",
                      border: "1px solid var(--ft-danger-text)",
                      color: "var(--ft-danger-pale)",
                    }}
                  >
                    {t("toolbar.close")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="ft-ledger-toolbar__header">
            {reportYear != null && onReportYearChange && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  onClick={() => onReportYearChange(reportYear - 1)}
                  style={yearBtnStyle}
                  aria-label={t("toolbar.prevYear")}
                  title={t("toolbar.prevYear")}
                >
                  ‹
                </button>
                <span
                  style={{
                    minWidth: "4.5rem",
                    textAlign: "center",
                    fontWeight: 700,
                    color: "var(--ft-text)",
                    fontSize: "0.95rem",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {t("toolbar.yearLabel", { year: reportYear })}
                </span>
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  onClick={() => onReportYearChange(reportYear + 1)}
                  style={yearBtnStyle}
                  aria-label={t("toolbar.nextYear")}
                  title={t("toolbar.nextYear")}
                >
                  ›
                </button>
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              flexWrap: "wrap",
            }}
          >
            {showExpand && (
              <div className="hidden md:block">
                <button
                  type="button"
                  className="ft-ledger-toolbar-btn"
                  data-testid="month-report-expand-all"
                  aria-label={expandCollapseLabel}
                  disabled={expandCollapseDisabled}
                  onClick={onExpandCollapseAll}
                  style={{
                    ...expandBtnStyle,
                    opacity: expandCollapseDisabled ? 0.45 : 1,
                    cursor: expandCollapseDisabled ? "not-allowed" : "pointer",
                  }}
                >
                  {expandCollapseLabel}
                </button>
              </div>
            )}

            <button
              type="button"
              className="ft-ledger-toolbar-btn"
              onClick={onExportCSV}
              style={{
                background: "var(--ft-accent-soft)",
                border: "1px solid var(--ft-accent-strong)",
                color: "var(--ft-accent)",
              }}
            >
              {t("toolbar.exportCsv")}
            </button>

            {onOpenRates && (
              <button
                type="button"
                className="ft-ledger-toolbar-btn"
                onClick={onOpenRates}
                style={{
                  background: "var(--ft-accent-soft)",
                  border: "1px solid var(--ft-success)",
                  color: "var(--ft-success)",
                }}
              >
                {t("toolbar.rates")}
              </button>
            )}

            {onOpenSettings && (
              <button
                type="button"
                className="ft-ledger-toolbar-btn"
                onClick={onOpenSettings}
                style={{
                  background: "var(--ft-border-subtle)",
                  border: "1px solid var(--ft-text-muted)",
                  color: "var(--ft-text-dim)",
                }}
              >
                {t("toolbar.settings")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
