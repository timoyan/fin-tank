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
import {
  applyNetFlowAndGrowth,
  computeFireTarget,
  computeProjectionSummary,
  createInitialBuckets,
  eventAnnualAmountNominal,
  getBucketTotal,
  resolvePensionAtAge,
} from "./projectionSteps";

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

  const buckets = createInitialBuckets(assetPool);
  const payoffYearSet = new Set(loanSchedule.payoffYears);
  const activeEvents = events.filter((e) => e.is_deleted !== 1);
  const rows: RetirementYearProjectionRow[] = [];

  const totalMonthlyPensionTwd =
    laborInsurance.monthlyAmount +
    (laborPension.payoutMode === "monthly" ? laborPension.monthlyAmount : 0) +
    nationalPension.monthlyAmount;

  const fire = computeFireTarget(plan, totalMonthlyPensionTwd);

  let depletionAge: number | null = null;
  let depletionYear: number | null = null;
  let targetAchievedAge: number | null = null;
  let targetAchievedYear: number | null = null;

  if (
    fire.fireTargetTwd === 0 ||
    assetPool.liquidPoolTwd >= fire.fireTargetTwd ||
    fire.pensionFullyCoversTarget
  ) {
    targetAchievedAge = currentAge;
    targetAchievedYear = currentYear;
  }

  for (let age = currentAge; age <= endAge; age++) {
    const t = age - currentAge;
    const year = currentYear + t;
    const deflatorStart = (1 + inflationRate) ** t;
    const deflatorEnd = (1 + inflationRate) ** (t + 1);
    const phase =
      age < plan.target_retirement_age ? "accumulation" : "retirement";

    const startTotalNominal = getBucketTotal(buckets);
    const contributionNominal =
      phase === "accumulation" ? plan.pre_retire_monthly_contribution * 12 : 0;
    const livingExpenseNominal =
      phase === "retirement"
        ? plan.post_retire_monthly_expense * 12 * deflatorStart
        : 0;
    const loanPaymentNominal = loanSchedule.yearlyPaymentsByYear[year] || 0;

    const { pensionIncomeNominal, lumpSumInflowNominal, pensionStartsThisAge } =
      resolvePensionAtAge({
        plan,
        laborInsurance,
        laborPension,
        nationalPension,
        age,
      });

    let milestoneNetNominal = 0;
    for (const ev of activeEvents) {
      milestoneNetNominal += eventAnnualAmountNominal(ev, age, deflatorStart);
    }

    const netFlow =
      pensionIncomeNominal +
      milestoneNetNominal -
      livingExpenseNominal -
      loanPaymentNominal;

    const investmentReturnNominal = applyNetFlowAndGrowth(buckets, {
      contributionNominal,
      lumpSumInflowNominal,
      netFlow,
      cashRate,
      investRate: phase === "accumulation" ? investPreRate : investPostRate,
    });

    const endTotalNominal = getBucketTotal(buckets);
    const isDepleted = endTotalNominal <= 0;

    const markers: SimulationMarker[] = [];
    if (age === plan.target_retirement_age) markers.push("retire");
    if (payoffYearSet.has(year)) markers.push("loan_paid_off");
    if (pensionStartsThisAge) markers.push("pension_start");
    if (isDepleted && depletionAge === null) {
      depletionAge = age;
      depletionYear = year;
      markers.push("depleted");
    }

    const startTotalReal = startTotalNominal / deflatorStart;
    const endTotalReal = endTotalNominal / deflatorEnd;

    if (targetAchievedAge === null && fire.fireTargetTwd > 0) {
      const targetMetric =
        plan.display_mode === "real" ? endTotalReal : endTotalNominal;
      if (targetMetric >= fire.fireTargetTwd) {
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

  const summary = computeProjectionSummary({
    plan,
    assetPool,
    fire,
    totalMonthlyPensionTwd,
    rows,
  });

  return {
    currentAge,
    currentYear,
    currentPoolTwd: summary.currentPoolTwd,
    liquidPoolTwd: assetPool.liquidPoolTwd,
    targetMode: fire.targetMode,
    swrPct: fire.swrPct,
    deductPensionsFromTarget: fire.deductPensionsFromTarget,
    targetMonthlyBasisTwd: fire.targetMonthlyBasisTwd,
    netMonthlyGapAfterPensionsTwd: fire.netMonthlyGapAfterPensionsTwd,
    currentPortfolioMonthlyPassiveTwd:
      summary.currentPortfolioMonthlyPassiveTwd,
    combinedMonthlyPassiveWithPensionTwd:
      summary.combinedMonthlyPassiveWithPensionTwd,
    finalAssetCheckpoint: fire.finalAssetCheckpoint,
    checkpointProjectedTwd: summary.checkpointProjectedTwd,
    checkpointSurplusTwd: summary.checkpointSurplusTwd,
    pensionFullyCoversTarget: fire.pensionFullyCoversTarget,
    fireTargetTwd: fire.fireTargetTwd,
    fireProgressPct: summary.fireProgressPct,
    targetAchievedAge,
    targetAchievedYear,
    depletionAge,
    depletionYear,
    pensionCoveragePct: summary.pensionCoveragePct,
    totalMonthlyPensionTwd,
    laborInsurance,
    laborPension,
    nationalPension,
    rows,
  };
}
