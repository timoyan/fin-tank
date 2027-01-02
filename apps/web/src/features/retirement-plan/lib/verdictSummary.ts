import type { RetirementPlan } from "@/shared/model/finance/types";
import type { RetirementProjectionResult } from "./projectionEngine";

export type RetirementVerdictTone = "positive" | "warning" | "neutral";

export type RetirementVerdictVariant =
  | "already_retired"
  | "pension_covered"
  | "living_on_track"
  | "living_depletes"
  | "living_shortfall"
  | "passive_met"
  | "passive_gap"
  | "final_met"
  | "final_gap";

export interface RetirementVerdict {
  tone: RetirementVerdictTone;
  variant: RetirementVerdictVariant;
  params: {
    retireAge: number;
    lifeExpectancyAge: number;
    achievableAge?: number;
    depletionAge?: number;
    endingTwd?: number;
    gapTwd?: number;
    monthlyPassiveTwd?: number;
    targetMonthlyTwd?: number;
    monthlyPensionTwd?: number;
    checkpoint?: "retirement_age" | "life_expectancy";
    projectedTwd?: number;
  };
  showQuickStartGuide: boolean;
}

/**
 * Computes a structured one-line conclusion from the retirement projection
 * and active plan so UI components only handle i18n formatting.
 */
export function buildRetirementVerdict(
  projection: RetirementProjectionResult,
  plan: RetirementPlan,
): RetirementVerdict {
  const showQuickStartGuide =
    projection.currentPoolTwd <= 0 &&
    (plan.pre_retire_monthly_contribution || 0) <= 0;

  const retireAge = plan.target_retirement_age;
  const lifeExpectancyAge = plan.life_expectancy_age;
  const lastRow = projection.rows[projection.rows.length - 1];
  const endingTwd = lastRow
    ? Math.round(
        plan.display_mode === "real"
          ? lastRow.endTotalReal
          : lastRow.endTotalNominal,
      )
    : Math.round(projection.currentPoolTwd);

  if (projection.targetMode === "final_asset") {
    const projectedTwd = Math.round(projection.checkpointProjectedTwd ?? 0);
    const surplus = Math.round(projection.checkpointSurplusTwd ?? 0);
    const checkpoint = projection.finalAssetCheckpoint;
    if (surplus >= 0) {
      return {
        tone: "positive",
        variant: "final_met",
        params: {
          retireAge,
          lifeExpectancyAge,
          checkpoint,
          projectedTwd,
          endingTwd: surplus,
        },
        showQuickStartGuide,
      };
    }
    return {
      tone: projection.depletionAge !== null ? "warning" : "neutral",
      variant: "final_gap",
      params: {
        retireAge,
        lifeExpectancyAge,
        checkpoint,
        projectedTwd,
        gapTwd: Math.abs(surplus),
      },
      showQuickStartGuide,
    };
  }

  if (
    projection.targetMode === "living_expense" &&
    projection.pensionFullyCoversTarget &&
    projection.depletionAge === null
  ) {
    return {
      tone: "positive",
      variant: "pension_covered",
      params: {
        retireAge,
        lifeExpectancyAge,
        monthlyPensionTwd: Math.round(projection.totalMonthlyPensionTwd),
      },
      showQuickStartGuide,
    };
  }

  if (projection.targetMode === "passive_income") {
    const targetMonthlyTwd = Math.round(projection.targetMonthlyBasisTwd);
    const monthlyPassiveTwd = Math.round(
      projection.deductPensionsFromTarget
        ? projection.combinedMonthlyPassiveWithPensionTwd
        : projection.currentPortfolioMonthlyPassiveTwd,
    );
    if (
      projection.pensionFullyCoversTarget ||
      (monthlyPassiveTwd >= targetMonthlyTwd && targetMonthlyTwd > 0)
    ) {
      return {
        tone: "positive",
        variant: "passive_met",
        params: {
          retireAge,
          lifeExpectancyAge,
          monthlyPassiveTwd,
          targetMonthlyTwd,
        },
        showQuickStartGuide,
      };
    }
    return {
      tone: "neutral",
      variant: "passive_gap",
      params: {
        retireAge,
        lifeExpectancyAge,
        monthlyPassiveTwd,
        targetMonthlyTwd,
        gapTwd: Math.max(0, targetMonthlyTwd - monthlyPassiveTwd),
      },
      showQuickStartGuide,
    };
  }

  // living_expense mode
  if (projection.depletionAge !== null) {
    return {
      tone: "warning",
      variant: "living_depletes",
      params: {
        retireAge,
        lifeExpectancyAge,
        depletionAge: projection.depletionAge,
      },
      showQuickStartGuide,
    };
  }

  if (projection.currentAge >= retireAge) {
    return {
      tone: "positive",
      variant: "already_retired",
      params: {
        retireAge,
        lifeExpectancyAge,
        endingTwd,
      },
      showQuickStartGuide,
    };
  }

  if (projection.targetAchievedAge !== null) {
    return {
      tone: "positive",
      variant: "living_on_track",
      params: {
        retireAge,
        lifeExpectancyAge,
        achievableAge: projection.targetAchievedAge,
        endingTwd,
      },
      showQuickStartGuide,
    };
  }

  const gapTwd = Math.max(
    0,
    Math.round(projection.fireTargetTwd - projection.liquidPoolTwd),
  );
  return {
    tone: "neutral",
    variant: "living_shortfall",
    params: {
      retireAge,
      lifeExpectancyAge,
      endingTwd,
      gapTwd,
    },
    showQuickStartGuide,
  };
}
