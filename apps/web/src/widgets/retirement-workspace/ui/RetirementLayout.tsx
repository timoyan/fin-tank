import { useState } from "react";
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

const SUB_TABS: Array<{ id: ManagementTab; label: string }> = [
  { id: "pool", label: "資產池與外部保單" },
  { id: "pensions", label: "台灣三層年金" },
  { id: "params", label: "核心參數與事件" },
];

/**
 * Responsive Retirement Planning Workspace (/retirement on desktop,
 * /more?tab=retirement on mobile).
 */
export default function RetirementLayout({
  embedInMore = false,
}: RetirementLayoutProps) {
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
          同步最新資料中…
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

      <nav className="ft-subnav" aria-label="退休規劃設定分頁">
        {SUB_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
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
            <h1>個人退休規劃</h1>
            {loading && (
              <span style={{ fontSize: "0.8125rem", color: ft.textMuted }}>
                同步最新資料中…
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
            結合個人水箱、投資部位與共享簿個人持分、外部保單及台灣三層年金，逐年模擬退休資產變化。
          </p>
        </div>
      </header>
      {content}
    </div>
  );
}
