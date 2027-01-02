import type {
  RetirementAssetCheckpoint,
  RetirementCashflowEvent,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import type { ResolvedAssetPool } from "./assetPool";
import type {
  LaborInsuranceResult,
  LaborPensionResult,
  NationalPensionResult,
} from "./pensions";
import type { RetirementYearProjectionRow } from "./projectionEngine";

interface SimulationBucketState {
  cashBucket: number;
  investBucket: number;
  externalBuckets: { value: number; rate: number }[];
  /** Tracks cumulative negative shortfall when total liquid assets are depleted. */
  deficit: number;
}

interface FireTargetComputation {
  targetMode: RetirementTargetMode;
  swrPct: number;
  deductPensionsFromTarget: boolean;
  finalAssetCheckpoint: RetirementAssetCheckpoint;
  targetMonthlyBasisTwd: number;
  netMonthlyGapAfterPensionsTwd: number;
  pensionFullyCoversTarget: boolean;
  fireTargetTwd: number;
}

export function createInitialBuckets(
  assetPool: ResolvedAssetPool,
): SimulationBucketState {
  let cashBucket = assetPool.selectedTanksTwd;
  const investBucket =
    assetPool.selectedInstrumentsTwd + assetPool.selectedBooksTwd;
  const externalBuckets = assetPool.externalAssets.map((a) => ({
    value: a.current_value_twd || 0,
    rate: (a.expected_return_pct || 0) / 100,
  }));
  let deficit = 0;

  // Normalize initial negative cash tanks cleanly so negative debt does not compound at +return
  if (cashBucket < 0) {
    deficit += -cashBucket;
    cashBucket = 0;
  }

  return { cashBucket, investBucket, externalBuckets, deficit };
}

export function getBucketTotal(state: SimulationBucketState): number {
  return (
    state.cashBucket +
    state.investBucket +
    state.externalBuckets.reduce((sum, b) => sum + b.value, 0) -
    state.deficit
  );
}

export function eventAnnualAmountNominal(
  ev: RetirementCashflowEvent,
  age: number,
  deflator: number,
): number {
  if (ev.is_deleted === 1 || !(ev.amount_twd > 0)) return 0;
  if (ev.frequency === "one_time") {
    if (age !== ev.start_age) return 0;
  } else {
    if (age < ev.start_age) return 0;
    if (ev.end_age !== null && age > ev.end_age) return 0;
  }
  const baseAnnual =
    ev.frequency === "monthly" ? ev.amount_twd * 12 : ev.amount_twd;
  const indexed = ev.adjust_for_inflation ? baseAnnual * deflator : baseAnnual;
  return ev.direction === "inflow" ? indexed : -indexed;
}

export function computeFireTarget(
  plan: RetirementPlan,
  totalMonthlyPensionTwd: number,
): FireTargetComputation {
  const targetMode: RetirementTargetMode =
    plan.target_mode === "passive_income" || plan.target_mode === "final_asset"
      ? plan.target_mode
      : "living_expense";
  const rawSwr = Number(plan.swr_pct);
  const swrPct = Number.isFinite(rawSwr)
    ? Math.min(20, Math.max(0.5, rawSwr))
    : 4.0;
  const deductPensionsFromTarget = Boolean(plan.deduct_pensions_from_target);
  const finalAssetCheckpoint: RetirementAssetCheckpoint =
    plan.final_asset_checkpoint === "retirement_age"
      ? "retirement_age"
      : "life_expectancy";

  if (targetMode === "final_asset") {
    return {
      targetMode,
      swrPct,
      deductPensionsFromTarget,
      finalAssetCheckpoint,
      targetMonthlyBasisTwd: 0,
      netMonthlyGapAfterPensionsTwd: 0,
      pensionFullyCoversTarget: false,
      fireTargetTwd: Math.max(0, Math.round(plan.target_final_asset_twd || 0)),
    };
  }

  const targetMonthlyBasisTwd =
    targetMode === "passive_income"
      ? Math.max(0, plan.target_monthly_passive_income_twd || 0)
      : Math.max(0, plan.post_retire_monthly_expense || 0);
  const netMonthlyGapAfterPensionsTwd = deductPensionsFromTarget
    ? Math.max(0, targetMonthlyBasisTwd - totalMonthlyPensionTwd)
    : targetMonthlyBasisTwd;
  const pensionFullyCoversTarget =
    deductPensionsFromTarget &&
    targetMonthlyBasisTwd > 0 &&
    netMonthlyGapAfterPensionsTwd === 0;
  const fireTargetTwd = Math.max(
    0,
    Math.round(netMonthlyGapAfterPensionsTwd * 12 * (100 / swrPct)),
  );

  return {
    targetMode,
    swrPct,
    deductPensionsFromTarget,
    finalAssetCheckpoint,
    targetMonthlyBasisTwd,
    netMonthlyGapAfterPensionsTwd,
    pensionFullyCoversTarget,
    fireTargetTwd,
  };
}

export function resolvePensionAtAge(opts: {
  plan: RetirementPlan;
  laborInsurance: LaborInsuranceResult;
  laborPension: LaborPensionResult;
  nationalPension: NationalPensionResult;
  age: number;
}): {
  pensionIncomeNominal: number;
  lumpSumInflowNominal: number;
  pensionStartsThisAge: boolean;
} {
  const { plan, laborInsurance, laborPension, nationalPension, age } = opts;

  let pensionMonthlyAtAge = 0;
  if (laborInsurance.enabled && age >= plan.labor_insurance.claimAge) {
    pensionMonthlyAtAge += laborInsurance.monthlyAmount;
  }
  if (
    laborPension.enabled &&
    laborPension.payoutMode === "monthly" &&
    age >= laborPension.claimAge
  ) {
    pensionMonthlyAtAge += laborPension.monthlyAmount;
  }
  if (nationalPension.enabled && age >= plan.national_pension.claimAge) {
    pensionMonthlyAtAge += nationalPension.monthlyAmount;
  }

  const lumpSumInflowNominal =
    laborPension.enabled &&
    laborPension.payoutMode === "lump_sum" &&
    age === laborPension.claimAge
      ? laborPension.lumpSumAmount
      : 0;

  const pensionStartsThisAge =
    (laborInsurance.enabled && age === plan.labor_insurance.claimAge) ||
    (laborPension.enabled && age === laborPension.claimAge) ||
    (nationalPension.enabled && age === plan.national_pension.claimAge);

  return {
    pensionIncomeNominal: pensionMonthlyAtAge * 12,
    lumpSumInflowNominal,
    pensionStartsThisAge,
  };
}

function withdrawFromBuckets(
  state: SimulationBucketState,
  amount: number,
): void {
  let remaining = amount;
  if (state.cashBucket > 0) {
    const take = Math.min(state.cashBucket, remaining);
    state.cashBucket -= take;
    remaining -= take;
  }
  if (remaining > 0 && state.investBucket > 0) {
    const take = Math.min(state.investBucket, remaining);
    state.investBucket -= take;
    remaining -= take;
  }
  if (remaining > 0) {
    for (const ext of state.externalBuckets) {
      if (ext.value > 0 && remaining > 0) {
        const take = Math.min(ext.value, remaining);
        ext.value -= take;
        remaining -= take;
      }
    }
  }
  if (remaining > 0) {
    state.deficit += remaining;
  }
}

export function applyNetFlowAndGrowth(
  state: SimulationBucketState,
  opts: {
    contributionNominal: number;
    lumpSumInflowNominal: number;
    netFlow: number;
    cashRate: number;
    investRate: number;
  },
): number {
  state.investBucket += opts.contributionNominal + opts.lumpSumInflowNominal;

  if (opts.netFlow >= 0) {
    if (state.deficit > 0) {
      const payDeficit = Math.min(state.deficit, opts.netFlow);
      state.deficit -= payDeficit;
      state.investBucket += opts.netFlow - payDeficit;
    } else {
      state.investBucket += opts.netFlow;
    }
  } else {
    withdrawFromBuckets(state, -opts.netFlow);
  }

  const cashGain = state.cashBucket > 0 ? state.cashBucket * opts.cashRate : 0;
  const investGain =
    state.investBucket > 0 ? state.investBucket * opts.investRate : 0;
  let extGain = 0;
  for (const ext of state.externalBuckets) {
    if (ext.value > 0) {
      const gain = ext.value * ext.rate;
      ext.value += gain;
      extGain += gain;
    }
  }
  state.cashBucket += cashGain;
  state.investBucket += investGain;

  return cashGain + investGain + extGain;
}

export function computeProjectionSummary(opts: {
  plan: RetirementPlan;
  assetPool: ResolvedAssetPool;
  fire: FireTargetComputation;
  totalMonthlyPensionTwd: number;
  rows: RetirementYearProjectionRow[];
}): {
  currentPoolTwd: number;
  currentPortfolioMonthlyPassiveTwd: number;
  combinedMonthlyPassiveWithPensionTwd: number;
  checkpointProjectedTwd: number | null;
  checkpointSurplusTwd: number | null;
  fireProgressPct: number;
  pensionCoveragePct: number;
} {
  const { plan, assetPool, fire, totalMonthlyPensionTwd, rows } = opts;

  const currentPoolTwd =
    assetPool.liquidPoolTwd +
    (plan.labor_pension.enabled ? plan.labor_pension.currentBalance || 0 : 0);

  const currentPortfolioMonthlyPassiveTwd = Math.max(
    0,
    Math.round(
      (Math.max(0, assetPool.liquidPoolTwd) * (fire.swrPct / 100)) / 12,
    ),
  );
  const combinedMonthlyPassiveWithPensionTwd =
    currentPortfolioMonthlyPassiveTwd + Math.round(totalMonthlyPensionTwd);

  let checkpointProjectedTwd: number | null = null;
  let checkpointSurplusTwd: number | null = null;
  if (fire.targetMode === "final_asset" && rows.length > 0) {
    const checkpointRow =
      fire.finalAssetCheckpoint === "retirement_age"
        ? (rows.find((r) => r.age === plan.target_retirement_age) ?? rows[0])
        : rows[rows.length - 1];
    if (checkpointRow) {
      checkpointProjectedTwd = Math.round(
        plan.display_mode === "real"
          ? checkpointRow.endTotalReal
          : checkpointRow.endTotalNominal,
      );
      checkpointSurplusTwd = checkpointProjectedTwd - fire.fireTargetTwd;
    }
  }

  let fireProgressPct = 0;
  if (fire.targetMode === "final_asset") {
    if (fire.fireTargetTwd === 0) {
      fireProgressPct = 100;
    } else if (checkpointProjectedTwd !== null) {
      fireProgressPct = Math.max(
        0,
        (checkpointProjectedTwd / fire.fireTargetTwd) * 100,
      );
    }
  } else if (fire.fireTargetTwd === 0 || fire.pensionFullyCoversTarget) {
    fireProgressPct = 100;
  } else {
    fireProgressPct = Math.max(
      0,
      (assetPool.liquidPoolTwd / fire.fireTargetTwd) * 100,
    );
  }

  const pensionCoveragePct =
    plan.post_retire_monthly_expense > 0
      ? Math.max(
          0,
          (totalMonthlyPensionTwd / plan.post_retire_monthly_expense) * 100,
        )
      : 0;

  return {
    currentPoolTwd,
    currentPortfolioMonthlyPassiveTwd,
    combinedMonthlyPassiveWithPensionTwd,
    checkpointProjectedTwd,
    checkpointSurplusTwd,
    fireProgressPct,
    pensionCoveragePct,
  };
}
