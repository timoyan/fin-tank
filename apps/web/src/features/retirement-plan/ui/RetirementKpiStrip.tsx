import { useTranslation } from "react-i18next";
import type {
  RetirementAssetCheckpoint,
  RetirementDisplayMode,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import type { RetirementProjectionResult } from "../lib/projectionEngine";
import { InlineNumericInput } from "./InlineNumericInput";
import {
  retirementCardTitleStyle,
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementHintStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementKpiStripProps {
  projection: RetirementProjectionResult;
  displayMode: RetirementDisplayMode;
  onChangeDisplayMode: (mode: RetirementDisplayMode) => void;
  plan?: RetirementPlan;
  onUpdatePlan?: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
}

const TARGET_MODE_IDS: RetirementTargetMode[] = [
  "living_expense",
  "passive_income",
  "final_asset",
];

const SWR_PRESETS = [3, 3.5, 4, 5];

function formatTwd(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString("zh-TW")}`;
}

/**
 * Top KPI strip displaying current retirement pool, switchable calculation
 * strategy bar (living-expense SWR, monthly passive income, final asset target),
 * target progress bar, achievement age, depletion status, and pension coverage %.
 */
export function RetirementKpiStrip({
  projection,
  displayMode,
  onChangeDisplayMode,
  plan,
  onUpdatePlan,
}: RetirementKpiStripProps) {
  const { t } = useTranslation("retirement");
  const progressClamped = Math.min(
    100,
    Math.max(0, projection.fireProgressPct),
  );
  const swrMultiple = (100 / projection.swrPct).toFixed(1).replace(/\.0$/, "");
  const targetMode = projection.targetMode;

  let targetCardTitle = t("kpi.targetTitleLiving");
  if (targetMode === "passive_income") {
    targetCardTitle = t("kpi.targetTitlePassive");
  } else if (targetMode === "final_asset") {
    targetCardTitle = t("kpi.targetTitleFinal");
  }

  let targetCardHint = t("kpi.hintLiving", {
    target: formatTwd(projection.fireTargetTwd),
    swr: projection.swrPct,
    multiple: swrMultiple,
    deducted: projection.deductPensionsFromTarget
      ? t("kpi.hintDeductedSuffix")
      : "",
  });
  if (targetMode === "living_expense" && projection.pensionFullyCoversTarget) {
    targetCardHint = t("kpi.hintLivingCovered", {
      amount: formatTwd(projection.totalMonthlyPensionTwd),
    });
  } else if (targetMode === "passive_income") {
    if (projection.pensionFullyCoversTarget) {
      targetCardHint = t("kpi.hintPassiveCovered", {
        target: formatTwd(projection.targetMonthlyBasisTwd),
        pool: formatTwd(projection.currentPortfolioMonthlyPassiveTwd),
      });
    } else {
      targetCardHint = t("kpi.hintPassive", {
        target: formatTwd(projection.targetMonthlyBasisTwd),
        capital: formatTwd(projection.fireTargetTwd),
        pool: formatTwd(projection.currentPortfolioMonthlyPassiveTwd),
        combined: projection.deductPensionsFromTarget
          ? t("kpi.hintPassiveCombinedSuffix", {
              amount: formatTwd(
                projection.combinedMonthlyPassiveWithPensionTwd,
              ),
            })
          : "",
      });
    }
  } else if (targetMode === "final_asset") {
    const checkpointLabel =
      projection.finalAssetCheckpoint === "retirement_age"
        ? t("kpi.checkpointNameRetire")
        : t("kpi.checkpointNameLife");
    const projected = projection.checkpointProjectedTwd ?? 0;
    const surplus = projection.checkpointSurplusTwd ?? 0;
    const deltaText =
      surplus >= 0
        ? t("kpi.deltaAbove", { amount: formatTwd(surplus) })
        : t("kpi.deltaBelow", { amount: formatTwd(Math.abs(surplus)) });
    targetCardHint = t("kpi.hintFinal", {
      checkpoint: checkpointLabel,
      target: formatTwd(projection.fireTargetTwd),
      projected: formatTwd(projected),
      delta: deltaText,
    });
  }

  return (
    <section
      className="glass-panel"
      aria-label={t("kpi.sectionAria")}
      style={retirementSectionStyle}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px 16px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h2 style={retirementCardTitleStyle}>{t("kpi.title")}</h2>
          <p style={retirementHintStyle}>
            {t("kpi.subtitle", {
              age: projection.currentAge,
              year: projection.currentYear,
            })}
          </p>
        </div>

        <fieldset
          aria-label={t("kpi.displayModeAria")}
          style={{
            margin: 0,
            display: "inline-flex",
            gap: "4px",
            padding: "3px",
            borderRadius: ft.radiusMd,
            background: ft.surfaceRaised,
            border: `1px solid ${ft.border}`,
          }}
        >
          <button
            type="button"
            className="ft-btn"
            aria-pressed={displayMode === "real"}
            onClick={() => onChangeDisplayMode("real")}
            style={{
              height: 34,
              minHeight: 34,
              paddingInline: "12px",
              fontSize: "0.8125rem",
              borderRadius: ft.radiusSm,
              background: displayMode === "real" ? ft.accent : "transparent",
              color:
                displayMode === "real" ? "var(--ft-on-rail)" : ft.textMuted,
            }}
          >
            {t("kpi.displayReal")}
          </button>
          <button
            type="button"
            className="ft-btn"
            aria-pressed={displayMode === "nominal"}
            onClick={() => onChangeDisplayMode("nominal")}
            style={{
              height: 34,
              minHeight: 34,
              paddingInline: "12px",
              fontSize: "0.8125rem",
              borderRadius: ft.radiusSm,
              background: displayMode === "nominal" ? ft.accent : "transparent",
              color:
                displayMode === "nominal" ? "var(--ft-on-rail)" : ft.textMuted,
            }}
          >
            {t("kpi.displayNominal")}
          </button>
        </fieldset>
      </div>

      {plan && onUpdatePlan && (
        <section
          className="glass-panel-light"
          aria-label={t("kpi.strategyAria")}
          style={{
            ...retirementSubCardStyle,
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px 14px",
            }}
          >
            <fieldset
              aria-label={t("kpi.targetModeAria")}
              style={{
                margin: 0,
                display: "inline-flex",
                flexWrap: "wrap",
                gap: "4px",
                padding: "3px",
                borderRadius: ft.radiusMd,
                background: ft.surfaceRaised,
                border: `1px solid ${ft.border}`,
              }}
            >
              {TARGET_MODE_IDS.map((id) => {
                const active = plan.target_mode === id;
                const label =
                  id === "living_expense"
                    ? t("kpi.modeLivingExpense")
                    : id === "passive_income"
                      ? t("kpi.modePassiveIncome")
                      : t("kpi.modeFinalAsset");
                return (
                  <button
                    key={id}
                    type="button"
                    className="ft-btn"
                    aria-pressed={active}
                    onClick={() => onUpdatePlan({ target_mode: id })}
                    style={{
                      height: 34,
                      minHeight: 34,
                      paddingInline: "12px",
                      fontSize: "0.8125rem",
                      borderRadius: ft.radiusSm,
                      background: active ? ft.accent : "transparent",
                      color: active ? "var(--ft-on-rail)" : ft.textMuted,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </fieldset>

            {plan.target_mode !== "final_asset" && (
              <div
                style={{
                  display: "inline-flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    color: ft.textMuted,
                  }}
                >
                  {t("kpi.swrLabel")}
                </span>
                {SWR_PRESETS.map((rate) => {
                  const active = Math.abs(plan.swr_pct - rate) < 0.001;
                  return (
                    <button
                      key={rate}
                      type="button"
                      className="ft-btn ft-btn--ghost"
                      aria-pressed={active}
                      onClick={() => onUpdatePlan({ swr_pct: rate })}
                      style={{
                        height: 30,
                        minHeight: 30,
                        paddingInline: "10px",
                        fontSize: "0.8rem",
                        background: active ? ft.accent : "transparent",
                        borderColor: active ? ft.accent : ft.border,
                        color: active ? "var(--ft-on-rail)" : ft.textSecondary,
                      }}
                    >
                      {rate}%
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: "12px",
              alignItems: "end",
            }}
          >
            {plan.target_mode !== "final_asset" ? (
              <>
                <InlineNumericInput
                  label={t("kpi.customSwr")}
                  value={plan.swr_pct}
                  min={0.5}
                  max={20}
                  step="0.1"
                  onCommit={(next) => {
                    if (next !== null) onUpdatePlan({ swr_pct: next });
                  }}
                />

                {plan.target_mode === "passive_income" && (
                  <InlineNumericInput
                    label={t("kpi.targetMonthlyPassive")}
                    value={plan.target_monthly_passive_income_twd}
                    min={0}
                    step="1000"
                    onCommit={(next) => {
                      if (next !== null) {
                        onUpdatePlan({
                          target_monthly_passive_income_twd: next,
                        });
                      }
                    }}
                  />
                )}

                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    minHeight: 40,
                    fontSize: "0.875rem",
                    color: ft.text,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    style={retirementCheckboxStyle}
                    checked={plan.deduct_pensions_from_target}
                    onChange={(e) =>
                      onUpdatePlan({
                        deduct_pensions_from_target: e.target.checked,
                      })
                    }
                  />
                  <span>{t("kpi.deductPensions")}</span>
                </label>
              </>
            ) : (
              <>
                <InlineNumericInput
                  label={t("kpi.targetFinalAsset")}
                  value={plan.target_final_asset_twd}
                  min={0}
                  step="100000"
                  onCommit={(next) => {
                    if (next !== null) {
                      onUpdatePlan({ target_final_asset_twd: next });
                    }
                  }}
                />

                <div style={retirementFieldLabelStyle}>
                  <span>{t("kpi.checkpointLabel")}</span>
                  <AppSelect
                    aria-label={t("kpi.checkpointLabel")}
                    value={plan.final_asset_checkpoint}
                    options={[
                      {
                        value: "life_expectancy",
                        label: t("kpi.checkpointLifeExpectancy"),
                      },
                      {
                        value: "retirement_age",
                        label: t("kpi.checkpointRetirementAge"),
                      },
                    ]}
                    onChange={(val) =>
                      onUpdatePlan({
                        final_asset_checkpoint:
                          val as RetirementAssetCheckpoint,
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
          gap: "12px",
        }}
      >
        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {t("kpi.poolTotalTitle")}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.text,
              lineHeight: 1.2,
            }}
          >
            {formatTwd(projection.currentPoolTwd)}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {t("kpi.liquidPool", {
              amount: formatTwd(projection.liquidPoolTwd),
            })}
            {targetMode !== "final_asset"
              ? t("kpi.estMonthlyPassive", {
                  swr: projection.swrPct,
                  amount: formatTwd(
                    projection.currentPortfolioMonthlyPassiveTwd,
                  ),
                })
              : ""}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {targetCardTitle}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.accentText,
              lineHeight: 1.2,
            }}
          >
            {projection.fireProgressPct.toFixed(1)}%
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.round(progressClamped)}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{
              height: 6,
              borderRadius: 999,
              background: ft.washSubtle,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progressClamped}%`,
                height: "100%",
                background: ft.accent,
              }}
            />
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {targetCardHint}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {t("kpi.achievedAgeTitle")}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color:
                projection.targetAchievedAge !== null
                  ? ft.successPale
                  : ft.warningText,
              lineHeight: 1.2,
            }}
          >
            {projection.targetAchievedAge !== null
              ? t("kpi.ageYears", { age: projection.targetAchievedAge })
              : t("kpi.notAchieved")}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {projection.targetAchievedYear !== null
              ? t("kpi.achievedYearHint", {
                  year: projection.targetAchievedYear,
                })
              : t("kpi.notAchievedHint")}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {t("kpi.depletionTitle")}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color:
                projection.depletionAge === null
                  ? ft.successPale
                  : ft.dangerPale,
              lineHeight: 1.2,
            }}
          >
            {projection.depletionAge === null
              ? t("kpi.fullHorizon")
              : t("kpi.depletionAgeValue", { age: projection.depletionAge })}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {projection.depletionYear === null
              ? t("kpi.noDepletionHint")
              : t("kpi.depletionYearHint", { year: projection.depletionYear })}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {t("kpi.pensionCoverageTitle")}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.text,
              lineHeight: 1.2,
            }}
          >
            {projection.pensionCoveragePct.toFixed(1)}%
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {t("kpi.pensionMonthlyHint", {
              amount: formatTwd(projection.totalMonthlyPensionTwd),
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
