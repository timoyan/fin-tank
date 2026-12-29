import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { type CsvExportDataset, CsvExportSection } from "@/features/export-csv";
import ExchangeRateDrawer from "@/features/manage-exchange-rates";
import {
  LedgerToolbar,
  type MonthReportTab,
  MonthReportTabPanels,
  useMonthReportWorkspace,
} from "@/features/month-report";
import { DialogShell } from "@/shared/ui/DialogShell";
import { useOverlayFocus } from "@/shared/ui/useOverlayFocus";

const SettingsDrawer = lazy(() => import("@/widgets/settings-drawer"));

function datasetForTab(tab: MonthReportTab): CsvExportDataset {
  if (tab === "investment") return "investments";
  if (tab === "dividend") return "dividends";
  return "transactions";
}

interface LedgerPanelProps {
  /** report：覆蓋層月度統計；page：獨立整頁（相容舊用法） */
  variant?: "page" | "report";
  onClose?: () => void;
}

export default function LedgerPanel({
  variant = "page",
  onClose,
}: LedgerPanelProps) {
  const { t } = useTranslation("report");
  const workspace = useMonthReportWorkspace();
  const { reportYear, setReportYearOverride, exportCSV, rates } = workspace;

  const [isRatesDrawerOpen, setIsRatesDrawerOpen] = useState(false);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  const [isQuickExportOpen, setIsQuickExportOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MonthReportTab>("ledger");
  const reportRef = useOverlayFocus(variant === "report", onClose);

  useEffect(() => {
    const shouldLock =
      variant === "report" || isRatesDrawerOpen || isSettingsDrawerOpen;
    if (shouldLock) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [variant, isRatesDrawerOpen, isSettingsDrawerOpen]);

  const panel = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1.5rem",
        height: "100%",
        minHeight: 0,
      }}
    >
      <LedgerToolbar
        variant={variant === "report" ? "report" : "page"}
        reportYear={reportYear}
        onReportYearChange={setReportYearOverride}
        onExportCSV={exportCSV}
        onOpenRates={
          variant === "page" ? () => setIsRatesDrawerOpen(true) : undefined
        }
        onOpenSettings={
          variant === "page" ? () => setIsSettingsDrawerOpen(true) : undefined
        }
        onClose={variant === "report" ? onClose : undefined}
      />

      <div
        style={{
          display: "flex",
          gap: "8px",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 4px",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          {(
            [
              ["ledger", t("tabs.ledger")],
              ["investment", t("tabs.investment")],
              ["dividend", t("tabs.dividend")],
              ["net-worth", t("tabs.netWorth")],
              ["bank", t("tabs.bank")],
              ["calendar", t("tabs.calendar")],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              aria-pressed={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              style={{
                margin: 0,
                padding: "4px 12px",
                borderRadius: "16px",
                fontFamily: "inherit",
                fontSize: "0.8rem",
                lineHeight: "inherit",
                cursor: "pointer",
                backgroundColor:
                  activeTab === tab
                    ? "var(--ft-accent-soft)"
                    : "var(--ft-hover-wash)",
                color:
                  activeTab === tab
                    ? "var(--ft-accent-text)"
                    : "var(--ft-text-muted)",
                border: `1px solid ${activeTab === tab ? "var(--ft-accent-soft)" : "var(--ft-border)"}`,
                transition: "all 0.2s",
                userSelect: "none",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="ft-btn ft-btn--panel"
          onClick={() => setIsQuickExportOpen(true)}
          style={{
            padding: "4px 12px",
            fontSize: "0.8rem",
            whiteSpace: "nowrap",
          }}
        >
          {t("drawer.quickExport")}
        </button>
      </div>

      <MonthReportTabPanels activeTab={activeTab} workspace={workspace} />

      <DialogShell
        open={isQuickExportOpen}
        onClose={() => setIsQuickExportOpen(false)}
        ariaLabel={t("drawer.quickExportTitle")}
        layer="dialog"
        contentStyle={{
          maxWidth: "480px",
          background: "var(--ft-surface)",
          border: "1px solid var(--ft-border)",
          borderRadius: "12px",
          padding: "1.25rem",
          boxShadow: "0 20px 40px var(--ft-overlay-scrim)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            marginBottom: "0.75rem",
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: "1rem",
              color: "var(--ft-text)",
            }}
          >
            {t("drawer.quickExportTitle")}
          </h3>
          <button
            type="button"
            className="ft-btn ft-btn--panel"
            aria-label={t("drawer.closeQuickExport")}
            onClick={() => setIsQuickExportOpen(false)}
            style={{ padding: "2px 10px", fontSize: "1rem" }}
          >
            &times;
          </button>
        </div>
        <CsvExportSection
          key={`${activeTab}-${reportYear}`}
          compact
          initialDataset={datasetForTab(activeTab)}
          initialPeriod="year"
          initialYear={reportYear}
        />
      </DialogShell>

      {variant === "page" && (
        <>
          <ExchangeRateDrawer
            isOpen={isRatesDrawerOpen}
            onClose={() => setIsRatesDrawerOpen(false)}
            rates={rates}
          />
          {isSettingsDrawerOpen ? (
            <Suspense fallback={null}>
              <SettingsDrawer
                isOpen={isSettingsDrawerOpen}
                onClose={() => setIsSettingsDrawerOpen(false)}
              />
            </Suspense>
          ) : null}
        </>
      )}
    </div>
  );

  if (variant === "report") {
    return createPortal(
      <>
        <button
          type="button"
          className="drawer-overlay open"
          onClick={onClose}
          onWheel={(e) => e.preventDefault()}
          aria-hidden
          tabIndex={-1}
        />
        <div
          ref={reportRef}
          role="dialog"
          aria-modal="true"
          aria-label={t("drawer.statsAria")}
          tabIndex={-1}
          style={{
            position: "fixed",
            inset: "0",
            zIndex: 2001,
            background: "var(--ft-glass-bg)",
            border: "none",
            borderRadius: "0",
            padding: "1rem",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            overscrollBehavior: "contain",
            boxShadow: "0 25px 50px var(--ft-overlay-scrim)",
          }}
        >
          {panel}
        </div>
      </>,
      document.body,
    );
  }

  return panel;
}
