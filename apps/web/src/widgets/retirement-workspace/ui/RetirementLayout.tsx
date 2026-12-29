import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AssetPoolSection,
  DividendCoverageSummaryCard,
  ParamsAndEventsSection,
  RetirementKpiStrip,
  RetirementTrajectoryChart,
  RetirementYearTable,
  TaiwanPensionsSection,
  useRetirementWorkspace,
} from "@/features/retirement-plan";
import { useOptionalAppUser } from "@/shared/model/appContext";
import { ft } from "@/shared/ui/tokens";

export interface RetirementLayoutProps {
  embedInMore?: boolean;
}

type ManagementTab = "pool" | "pensions" | "params";

const SUB_TAB_IDS: ManagementTab[] = ["pool", "pensions", "params"];

/**
 * Responsive Retirement Planning Workspace (/retirement on desktop,
 * /more?tab=retirement on mobile).
 */
export default function RetirementLayout({
  embedInMore = false,
}: RetirementLayoutProps) {
  const { t } = useTranslation("retirement");
  const user = useOptionalAppUser();
  const [activeTab, setActiveTab] = useState<ManagementTab>("pool");

  const {
    plan,
    assetPool,
    loanSchedule,
    events,
    projection,
    dividendCoverage,
    dividendLoading,
    loading,
    error,
    computeSuggestedExpense,
    updatePlan,
    setDisplayMode,
    toggleLinkedId,
    saveExternalAsset,
    deleteExternalAsset,
    saveCashflowEvent,
    deleteCashflowEvent,
  } = useRetirementWorkspace({ userId: user?.id ?? null });

  const content = (
    <div
      className={
        embedInMore
          ? "ft-retirement-body ft-retirement-body--embedded"
          : "ft-retirement-body"
      }
    >
      {embedInMore && loading && (
        <span
          style={{
            fontSize: "0.8125rem",
            color: ft.textMuted,
          }}
        >
          {t("page.syncing")}
        </span>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px 16px",
            borderRadius: ft.radiusMd,
            background: ft.dangerSoft,
            border: `1px solid ${ft.dangerBorder}`,
            color: ft.dangerPale,
            fontSize: "0.875rem",
          }}
        >
          {error}
        </div>
      )}

      <RetirementKpiStrip
        projection={projection}
        displayMode={plan.display_mode}
        onChangeDisplayMode={setDisplayMode}
        plan={plan}
        onUpdatePlan={updatePlan}
      />

      <DividendCoverageSummaryCard
        coverage={dividendCoverage}
        loading={dividendLoading}
      />

      <RetirementTrajectoryChart
        rows={projection.rows}
        fireTargetTwd={projection.fireTargetTwd}
        displayMode={plan.display_mode}
        targetMode={projection.targetMode}
      />

      <nav className="ft-subnav" aria-label={t("page.subNavAria")}>
        {SUB_TAB_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={activeTab === id}
            onClick={() => setActiveTab(id)}
          >
            {t(`tabs.${id}`)}
          </button>
        ))}
      </nav>

      {activeTab === "pool" && (
        <AssetPoolSection
          assetPool={assetPool}
          loanSchedule={loanSchedule}
          onToggleLinked={toggleLinkedId}
          onSaveExternalAsset={saveExternalAsset}
          onDeleteExternalAsset={deleteExternalAsset}
        />
      )}

      {activeTab === "pensions" && (
        <TaiwanPensionsSection
          plan={plan}
          laborInsuranceResult={projection.laborInsurance}
          laborPensionResult={projection.laborPension}
          nationalPensionResult={projection.nationalPension}
          onUpdatePlan={updatePlan}
        />
      )}

      {activeTab === "params" && (
        <ParamsAndEventsSection
          plan={plan}
          currentAge={projection.currentAge}
          currentYear={projection.currentYear}
          events={events}
          onUpdatePlan={updatePlan}
          onComputeSuggestedExpense={computeSuggestedExpense}
          onSaveEvent={saveCashflowEvent}
          onDeleteEvent={deleteCashflowEvent}
        />
      )}

      <RetirementYearTable
        rows={projection.rows}
        displayMode={plan.display_mode}
      />
    </div>
  );

  if (embedInMore) {
    return content;
  }

  return (
    <div className="ft-retirement-page">
      <header className="ft-overview-pulse">
        <div
          className="ft-overview-pulse-main"
          style={{ maxWidth: 1120, width: "100%", margin: "0 auto" }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: "8px 16px",
            }}
          >
            <h1>{t("page.title")}</h1>
            {loading && (
              <span style={{ fontSize: "0.8125rem", color: ft.textMuted }}>
                {t("page.syncing")}
              </span>
            )}
          </div>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.875rem",
              color: ft.textMuted,
              lineHeight: 1.5,
            }}
          >
            {t("page.subtitle")}
          </p>
        </div>
      </header>
      {content}
    </div>
  );
}
