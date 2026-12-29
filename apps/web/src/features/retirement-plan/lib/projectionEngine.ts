import type {
  RetirementAssetCheckpoint,
  RetirementCashflowEvent,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import type { ResolvedAssetPool } from "./assetPool";
import type { LoanCashflowSchedule } from "./loanCashflow";
import {
  computeLaborInsurancePension,
  computeLaborPensionProjection,
  computeNationalPension,
  type LaborInsuranceResult,
  type LaborPensionResult,
  type NationalPensionResult,
} from "./pensions";

export type SimulationMarker =
  "retire" | "loan_paid_off" | "pension_start" | "depleted";

export interface RetirementYearProjectionRow {
  age: number;
  year: number;
  phase: "accumulation" | "retirement";
  startTotalNominal: number;
  endTotalNominal: number;
  startTotalReal: number;
  endTotalReal: number;
  contributionNominal: number;
  contributionReal: number;
  pensionIncomeNominal: number;
  pensionIncomeReal: number;
  lumpSumInflowNominal: number;
  lumpSumInflowReal: number;
  milestoneNetNominal: number;
  milestoneNetReal: number;
  livingExpenseNominal: number;
  livingExpenseReal: number;
  loanPaymentNominal: number;
  loanPaymentReal: number;
  investmentReturnNominal: number;
  investmentReturnReal: number;
  isDepleted: boolean;
  markers: SimulationMarker[];
}

export interface RetirementProjectionResult {
  currentAge: number;
  currentYear: number;
  currentPoolTwd: number;
  liquidPoolTwd: number;
  targetMode: RetirementTargetMode;
  swrPct: number;
  deductPensionsFromTarget: boolean;
  targetMonthlyBasisTwd: number;
  netMonthlyGapAfterPensionsTwd: number;
  currentPortfolioMonthlyPassiveTwd: number;
  combinedMonthlyPassiveWithPensionTwd: number;
  finalAssetCheckpoint: RetirementAssetCheckpoint;
  checkpointProjectedTwd: number | null;
  checkpointSurplusTwd: number | null;
  pensionFullyCoversTarget: boolean;
  fireTargetTwd: number;
  fireProgressPct: number;
  targetAchievedAge: number | null;
  targetAchievedYear: number | null;
  depletionAge: number | null;
  depletionYear: number | null;
  pensionCoveragePct: number;
  totalMonthlyPensionTwd: number;
  laborInsurance: LaborInsuranceResult;
  laborPension: LaborPensionResult;
  nationalPension: NationalPensionResult;
  rows: RetirementYearProjectionRow[];
}

function eventAnnualAmountNominal(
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

/**
 * Deterministic multi-bucket retirement simulation from current age through
 * life expectancy age, enforcing zero growth on depleted pools and computing
 * both nominal and today's purchasing-power (real) series.
 */
export function runRetirementProjection(opts: {
  plan: RetirementPlan;
  assetPool: ResolvedAssetPool;
  loanSchedule: LoanCashflowSchedule;
  events: readonly RetirementCashflowEvent[];
  currentYear: number;
}): RetirementProjectionResult {
  const { plan, assetPool, loanSchedule, events, currentYear } = opts;

  const currentAge = Math.max(0, currentYear - plan.birth_year);
  const endAge = Math.max(currentAge, plan.life_expectancy_age);
  const inflationRate = (plan.inflation_rate_pct || 0) / 100;
  const cashRate = (plan.cash_return_pct || 0) / 100;
  const investPreRate = (plan.invest_pre_return_pct || 0) / 100;
  const investPostRate = (plan.invest_post_return_pct || 0) / 100;

  const laborInsurance = computeLaborInsurancePension(plan.labor_insurance);
  const laborPension = computeLaborPensionProjection(
    plan.labor_pension,
    currentAge,
  );
  const nationalPension = computeNationalPension(
    plan.national_pension,
    plan.labor_insurance,
  );

  let cashBucket = assetPool.selectedTanksTwd;
  let investBucket =
    assetPool.selectedInstrumentsTwd + assetPool.selectedBooksTwd;
  const externalBuckets = assetPool.externalAssets.map((a) => ({
    value: a.current_value_twd || 0,
    rate: (a.expected_return_pct || 0) / 100,
  }));
  // Tracks cumulative negative shortfall when total liquid assets are depleted.
  let deficit = 0;

  const bucketTotal = () =>
    cashBucket +
    investBucket +
    externalBuckets.reduce((sum, b) => sum + b.value, 0) -
    deficit;

  // Normalize initial negative cash tanks cleanly so negative debt does not compound at +return
  if (cashBucket < 0) {
    deficit += -cashBucket;
    cashBucket = 0;
  }

  const payoffYearSet = new Set(loanSchedule.payoffYears);
  const rows: RetirementYearProjectionRow[] = [];

  let depletionAge: number | null = null;
  let depletionYear: number | null = null;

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

  const totalMonthlyPensionTwd =
    laborInsurance.monthlyAmount +
    (laborPension.payoutMode === "monthly" ? laborPension.monthlyAmount : 0) +
    nationalPension.monthlyAmount;

  let targetMonthlyBasisTwd = 0;
  let netMonthlyGapAfterPensionsTwd = 0;
  let pensionFullyCoversTarget = false;
  let fireTargetTwd = 0;

  if (targetMode === "final_asset") {
    fireTargetTwd = Math.max(0, Math.round(plan.target_final_asset_twd || 0));
  } else {
    targetMonthlyBasisTwd =
      targetMode === "passive_income"
        ? Math.max(0, plan.target_monthly_passive_income_twd || 0)
        : Math.max(0, plan.post_retire_monthly_expense || 0);
    netMonthlyGapAfterPensionsTwd = deductPensionsFromTarget
      ? Math.max(0, targetMonthlyBasisTwd - totalMonthlyPensionTwd)
      : targetMonthlyBasisTwd;
    pensionFullyCoversTarget =
      deductPensionsFromTarget &&
      targetMonthlyBasisTwd > 0 &&
      netMonthlyGapAfterPensionsTwd === 0;
    fireTargetTwd = Math.max(
      0,
      Math.round(netMonthlyGapAfterPensionsTwd * 12 * (100 / swrPct)),
    );
  }

  let targetAchievedAge: number | null = null;
  let targetAchievedYear: number | null = null;

  if (
    fireTargetTwd === 0 ||
    assetPool.liquidPoolTwd >= fireTargetTwd ||
    pensionFullyCoversTarget
  ) {
    targetAchievedAge = currentAge;
    targetAchievedYear = currentYear;
  }

  const activeEvents = events.filter((e) => e.is_deleted !== 1);

  for (let age = currentAge; age <= endAge; age++) {
    const t = age - currentAge;
    const year = currentYear + t;
    const deflatorStart = (1 + inflationRate) ** t;
    const deflatorEnd = (1 + inflationRate) ** (t + 1);
    const phase =
      age < plan.target_retirement_age ? "accumulation" : "retirement";

    const startTotalNominal = bucketTotal();
    const contributionNominal =
      phase === "accumulation" ? plan.pre_retire_monthly_contribution * 12 : 0;
    const livingExpenseNominal =
      phase === "retirement"
        ? plan.post_retire_monthly_expense * 12 * deflatorStart
        : 0;
    const loanPaymentNominal = loanSchedule.yearlyPaymentsByYear[year] || 0;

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
    const pensionIncomeNominal = pensionMonthlyAtAge * 12;

    const lumpSumInflowNominal =
      laborPension.enabled &&
      laborPension.payoutMode === "lump_sum" &&
      age === laborPension.claimAge
        ? laborPension.lumpSumAmount
        : 0;

    let milestoneNetNominal = 0;
    for (const ev of activeEvents) {
      milestoneNetNominal += eventAnnualAmountNominal(ev, age, deflatorStart);
    }

    // Apply inflows into investment bucket and resolve net cashflows
    investBucket += contributionNominal + lumpSumInflowNominal;
    const netFlow =
      pensionIncomeNominal +
      milestoneNetNominal -
      livingExpenseNominal -
      loanPaymentNominal;

    if (netFlow >= 0) {
      if (deficit > 0) {
        const payDeficit = Math.min(deficit, netFlow);
        deficit -= payDeficit;
        investBucket += netFlow - payDeficit;
      } else {
        investBucket += netFlow;
      }
    } else {
      let remaining = -netFlow;
      if (cashBucket > 0) {
        const take = Math.min(cashBucket, remaining);
        cashBucket -= take;
        remaining -= take;
      }
      if (remaining > 0 && investBucket > 0) {
        const take = Math.min(investBucket, remaining);
        investBucket -= take;
        remaining -= take;
      }
      if (remaining > 0) {
        for (const ext of externalBuckets) {
          if (ext.value > 0 && remaining > 0) {
            const take = Math.min(ext.value, remaining);
            ext.value -= take;
            remaining -= take;
          }
        }
      }
      if (remaining > 0) {
        deficit += remaining;
      }
    }

    const investRate =
      phase === "accumulation" ? investPreRate : investPostRate;
    const cashGain = cashBucket > 0 ? cashBucket * cashRate : 0;
    const investGain = investBucket > 0 ? investBucket * investRate : 0;
    let extGain = 0;
    for (const ext of externalBuckets) {
      if (ext.value > 0) {
        const gain = ext.value * ext.rate;
        ext.value += gain;
        extGain += gain;
      }
    }
    cashBucket += cashGain;
    investBucket += investGain;

    const investmentReturnNominal = cashGain + investGain + extGain;
    const endTotalNominal = bucketTotal();
    const isDepleted = endTotalNominal <= 0;

    const markers: SimulationMarker[] = [];
    if (age === plan.target_retirement_age) markers.push("retire");
    if (payoffYearSet.has(year)) markers.push("loan_paid_off");
    if (
      (laborInsurance.enabled && age === plan.labor_insurance.claimAge) ||
      (laborPension.enabled && age === laborPension.claimAge) ||
      (nationalPension.enabled && age === plan.national_pension.claimAge)
    ) {
      markers.push("pension_start");
    }
    if (isDepleted && depletionAge === null) {
      depletionAge = age;
      depletionYear = year;
      markers.push("depleted");
    }

    const startTotalReal = startTotalNominal / deflatorStart;
    const endTotalReal = endTotalNominal / deflatorEnd;

    if (targetAchievedAge === null && fireTargetTwd > 0) {
      const targetMetric =
        plan.display_mode === "real" ? endTotalReal : endTotalNominal;
      if (targetMetric >= fireTargetTwd) {
        targetAchievedAge = age;
        targetAchievedYear = year;
      }
    }

    rows.push({
      age,
      year,
      phase,
      startTotalNominal,
      endTotalNominal,
      startTotalReal,
      endTotalReal,
      contributionNominal,
      contributionReal: contributionNominal / deflatorStart,
      pensionIncomeNominal,
      pensionIncomeReal: pensionIncomeNominal / deflatorStart,
      lumpSumInflowNominal,
      lumpSumInflowReal: lumpSumInflowNominal / deflatorStart,
      milestoneNetNominal,
      milestoneNetReal: milestoneNetNominal / deflatorStart,
      livingExpenseNominal,
      livingExpenseReal: livingExpenseNominal / deflatorStart,
      loanPaymentNominal,
      loanPaymentReal: loanPaymentNominal / deflatorStart,
      investmentReturnNominal,
      investmentReturnReal: investmentReturnNominal / deflatorStart,
      isDepleted,
      markers,
    });
  }

  const currentPoolTwd =
    assetPool.liquidPoolTwd +
    (plan.labor_pension.enabled ? plan.labor_pension.currentBalance || 0 : 0);

  const currentPortfolioMonthlyPassiveTwd = Math.max(
    0,
    Math.round((Math.max(0, assetPool.liquidPoolTwd) * (swrPct / 100)) / 12),
  );
  const combinedMonthlyPassiveWithPensionTwd =
    currentPortfolioMonthlyPassiveTwd + Math.round(totalMonthlyPensionTwd);

  let checkpointProjectedTwd: number | null = null;
  let checkpointSurplusTwd: number | null = null;
  if (targetMode === "final_asset" && rows.length > 0) {
    const checkpointRow =
      finalAssetCheckpoint === "retirement_age"
        ? (rows.find((r) => r.age === plan.target_retirement_age) ?? rows[0])
        : rows[rows.length - 1];
    if (checkpointRow) {
      checkpointProjectedTwd = Math.round(
        plan.display_mode === "real"
          ? checkpointRow.endTotalReal
          : checkpointRow.endTotalNominal,
      );
      checkpointSurplusTwd = checkpointProjectedTwd - fireTargetTwd;
    }
  }

  let fireProgressPct = 0;
  if (targetMode === "final_asset") {
    if (fireTargetTwd === 0) {
      fireProgressPct = 100;
    } else if (checkpointProjectedTwd !== null) {
      fireProgressPct = Math.max(
        0,
        (checkpointProjectedTwd / fireTargetTwd) * 100,
      );
    }
  } else if (fireTargetTwd === 0 || pensionFullyCoversTarget) {
    fireProgressPct = 100;
  } else {
    fireProgressPct = Math.max(
      0,
      (assetPool.liquidPoolTwd / fireTargetTwd) * 100,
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
    currentAge,
    currentYear,
    currentPoolTwd,
    liquidPoolTwd: assetPool.liquidPoolTwd,
    targetMode,
    swrPct,
    deductPensionsFromTarget,
    targetMonthlyBasisTwd,
    netMonthlyGapAfterPensionsTwd,
    currentPortfolioMonthlyPassiveTwd,
    combinedMonthlyPassiveWithPensionTwd,
    finalAssetCheckpoint,
    checkpointProjectedTwd,
    checkpointSurplusTwd,
    pensionFullyCoversTarget,
    fireTargetTwd,
    fireProgressPct,
    targetAchievedAge,
    targetAchievedYear,
    depletionAge,
    depletionYear,
    pensionCoveragePct,
    totalMonthlyPensionTwd,
    laborInsurance,
    laborPension,
    nationalPension,
    rows,
  };
}
