import { useTranslation } from "react-i18next";
import {
  AdvancedAssumptionsSection,
  AssetPoolSection,
  buildRetirementVerdict,
  CashflowEventsSection,
  DividendCoverageSummaryCard,
  RetirementCollapsibleSection,
  RetirementCoreInputsCard,
  RetirementKpiStrip,
  RetirementTrajectoryChart,
  RetirementVerdictBanner,
  RetirementYearTable,
  TaiwanPensionsSection,
  useRetirementWorkspace,
} from "@/features/retirement-plan";
import { formatNumber } from "@/shared/i18n";
import { useOptionalAppUser } from "@/shared/model/appContext";
import { ft } from "@/shared/ui/tokens";

export interface RetirementLayoutProps {
  embedInMore?: boolean;
}

function fmtTwd(amount: number): string {
  return `NT$ ${formatNumber(Math.round(amount))}`;
}

/**
 * Responsive Retirement Planning Workspace (/retirement on desktop,
 * /more?tab=retirement on mobile). Uses a single-page progressive-disclosure
 * flow: verdict banner -> core 4 inputs -> KPI & dividend -> trajectory chart
 * -> 4 default-collapsed advanced panels -> yearly table.
 */
export default function RetirementLayout({
  embedInMore = false,
}: RetirementLayoutProps) {
  const { t } = useTranslation("retirement");
  const user = useOptionalAppUser();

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

  const verdict = buildRetirementVerdict(projection, plan);

  const targetModeLabel =
    plan.target_mode === "passive_income"
      ? t("kpi.modePassiveIncome")
      : plan.target_mode === "final_asset"
        ? t("kpi.modeFinalAsset")
        : t("kpi.modeLivingExpense");

  const assumptionsSummary =
    plan.target_mode === "final_asset"
      ? t("collapsible.assumptionsSummaryFinal", {
          mode: targetModeLabel,
          inflation: plan.inflation_rate_pct,
          investPre: plan.invest_pre_return_pct,
        })
      : t("collapsible.assumptionsSummary", {
          mode: targetModeLabel,
          swr: plan.swr_pct,
          inflation: plan.inflation_rate_pct,
          investPre: plan.invest_pre_return_pct,
        });

  const poolSummary = t("collapsible.poolSummary", {
    total: fmtTwd(projection.currentPoolTwd),
    externalCount: assetPool.externalAssets.length,
  });

  const eventsSummary = t("collapsible.eventsSummary", {
    count: events.length,
  });

  const enabledPensionCount = [
    plan.labor_insurance.enabled,
    plan.labor_pension.enabled,
    plan.national_pension.enabled,
  ].filter(Boolean).length;

  const pensionsSummary = t("collapsible.pensionsSummary", {
    count: enabledPensionCount,
    amount: fmtTwd(projection.totalMonthlyPensionTwd),
  });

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

      <RetirementVerdictBanner verdict={verdict} />

      <RetirementCoreInputsCard
        plan={plan}
        currentAge={projection.currentAge}
        currentYear={projection.currentYear}
        onUpdatePlan={updatePlan}
        onComputeSuggestedExpense={computeSuggestedExpense}
      />

      <RetirementKpiStrip
        projection={projection}
        displayMode={plan.display_mode}
        onChangeDisplayMode={setDisplayMode}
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

      <div style={{ display: "grid", gap: "12px" }}>
        <RetirementCollapsibleSection
          id="retirement-assumptions"
          title={t("collapsible.assumptionsTitle")}
          summary={assumptionsSummary}
        >
          <AdvancedAssumptionsSection
            plan={plan}
            currentAge={projection.currentAge}
            onUpdatePlan={updatePlan}
          />
        </RetirementCollapsibleSection>

        <RetirementCollapsibleSection
          id="retirement-pool"
          title={t("collapsible.poolTitle")}
          summary={poolSummary}
        >
          <AssetPoolSection
            assetPool={assetPool}
            loanSchedule={loanSchedule}
            onToggleLinked={toggleLinkedId}
            onSaveExternalAsset={saveExternalAsset}
            onDeleteExternalAsset={deleteExternalAsset}
          />
        </RetirementCollapsibleSection>

        <RetirementCollapsibleSection
          id="retirement-events"
          title={t("collapsible.eventsTitle")}
          summary={eventsSummary}
        >
          <CashflowEventsSection
            events={events}
            currentAge={projection.currentAge}
            lifeExpectancyAge={plan.life_expectancy_age}
            onSaveEvent={saveCashflowEvent}
            onDeleteEvent={deleteCashflowEvent}
          />
        </RetirementCollapsibleSection>

        <RetirementCollapsibleSection
          id="retirement-pensions"
          title={t("collapsible.pensionsTitle")}
          badge={t("collapsible.pensionsOptionalBadge")}
          summary={pensionsSummary}
        >
          <TaiwanPensionsSection
            plan={plan}
            laborInsuranceResult={projection.laborInsurance}
            laborPensionResult={projection.laborPension}
            nationalPensionResult={projection.nationalPension}
            onUpdatePlan={updatePlan}
          />
        </RetirementCollapsibleSection>
      </div>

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
