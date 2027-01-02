import { useTranslation } from "react-i18next";
import type { RetirementDisplayMode } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import type { RetirementProjectionResult } from "../lib/projectionEngine";
import {
  retirementCardTitleStyle,
  retirementHintStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementKpiStripProps {
  projection: RetirementProjectionResult;
  displayMode: RetirementDisplayMode;
  onChangeDisplayMode: (mode: RetirementDisplayMode) => void;
}

function formatTwd(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString("zh-TW")}`;
}

/**
 * Top KPI strip displaying current retirement pool, target progress bar,
 * achievement age, depletion status, pension coverage %, and real/nominal toggle.
 * Target-mode strategy controls live in AdvancedAssumptionsSection.
 */
export function RetirementKpiStrip({
  projection,
  displayMode,
  onChangeDisplayMode,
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

      <p style={retirementHintStyle}>{t("glossary.displayMode")}</p>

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
