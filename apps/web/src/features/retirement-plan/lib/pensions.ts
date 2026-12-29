import type {
  LaborInsuranceConfig,
  LaborPensionConfig,
  NationalPensionConfig,
} from "@/shared/model/finance/types";

export interface LaborInsuranceResult {
  enabled: boolean;
  effectiveYears: number;
  adjustmentFactor: number;
  formulaMonthly: number;
  monthlyAmount: number;
  isOverridden: boolean;
}

export interface LaborPensionResult {
  enabled: boolean;
  projectedAccountBalanceAtClaim: number;
  monthlyAmount: number;
  lumpSumAmount: number;
  payoutMode: "monthly" | "lump_sum";
  claimAge: number;
  isOverridden: boolean;
}

export interface NationalPensionResult {
  enabled: boolean;
  effectiveYears: number;
  formulaAMonthly: number;
  formulaBMonthly: number;
  effectiveFormula: "A" | "B" | null;
  formulaLockedToBByLaborInsurance: boolean;
  combined15YearEligibleHint: boolean;
  combinedYears: number;
  monthlyAmount: number;
  isOverridden: boolean;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * Compute Taiwan Labor Insurance Old-Age Pension (勞保老年年金 B 式).
 * Standard formula: avgMonthlySalary × totalYears × 1.55% × (1 ± 4%/yr, max ±20%) × safetyHaircut.
 */
export function computeLaborInsurancePension(
  config: LaborInsuranceConfig,
): LaborInsuranceResult {
  if (!config.enabled) {
    return {
      enabled: false,
      effectiveYears: 0,
      adjustmentFactor: 1,
      formulaMonthly: 0,
      monthlyAmount: 0,
      isOverridden: false,
    };
  }

  const effectiveYears = Math.max(
    0,
    (config.accumulatedYears || 0) + (config.futureContributeYears || 0),
  );
  const deltaYears = clamp((config.claimAge || 65) - 65, -5, 5);
  const adjustmentFactor = 1 + deltaYears * 0.04;
  const haircutFactor = clamp((config.haircutPct ?? 100) / 100, 0, 1);

  const formulaMonthly = Math.round(
    Math.max(0, config.avgMonthlySalary || 0) *
      effectiveYears *
      0.0155 *
      adjustmentFactor *
      haircutFactor,
  );

  const isOverridden =
    typeof config.manualMonthlyOverride === "number" &&
    Number.isFinite(config.manualMonthlyOverride);

  return {
    enabled: true,
    effectiveYears,
    adjustmentFactor,
    formulaMonthly,
    monthlyAmount: isOverridden
      ? Math.max(0, Math.round(config.manualMonthlyOverride as number))
      : formulaMonthly,
    isOverridden,
  };
}

/**
 * Project Taiwan Labor Pension New System Individual Account (勞退新制個人專戶)
 * year by year until `claimAge`.
 */
export function computeLaborPensionProjection(
  config: LaborPensionConfig,
  currentAge: number,
): LaborPensionResult {
  if (!config.enabled) {
    return {
      enabled: false,
      projectedAccountBalanceAtClaim: 0,
      monthlyAmount: 0,
      lumpSumAmount: 0,
      payoutMode: config.payoutMode,
      claimAge: config.claimAge,
      isOverridden: false,
    };
  }

  const claimAge = Math.max(60, Math.round(config.claimAge || 60));
  const yearsUntilClaim = Math.max(0, claimAge - Math.round(currentAge));
  const r = (config.expectedReturnPct || 0) / 100;
  const contribRate = clamp(
    ((config.employerRatePct || 0) + (config.voluntaryRatePct || 0)) / 100,
    0,
    1,
  );
  const annualContrib =
    Math.max(0, config.monthlySalary || 0) * contribRate * 12;

  let balance = Math.max(0, config.currentBalance || 0);
  for (let i = 0; i < yearsUntilClaim; i++) {
    const contrib = i < (config.futureContributeYears || 0) ? annualContrib : 0;
    balance = (balance + contrib) * (1 + r);
  }
  const projectedBalance = Math.max(0, Math.round(balance));

  const isOverridden =
    typeof config.manualMonthlyOverride === "number" &&
    Number.isFinite(config.manualMonthlyOverride);

  if (config.payoutMode === "lump_sum") {
    return {
      enabled: true,
      projectedAccountBalanceAtClaim: projectedBalance,
      monthlyAmount: 0,
      lumpSumAmount: isOverridden
        ? Math.max(0, Math.round(config.manualMonthlyOverride as number))
        : projectedBalance,
      payoutMode: "lump_sum",
      claimAge,
      isOverridden,
    };
  }

  const annuityYears = Math.max(1, config.annuityYears || 20);
  const formulaMonthly = Math.round(projectedBalance / (annuityYears * 12));
  return {
    enabled: true,
    projectedAccountBalanceAtClaim: projectedBalance,
    monthlyAmount: isOverridden
      ? Math.max(0, Math.round(config.manualMonthlyOverride as number))
      : formulaMonthly,
    lumpSumAmount: 0,
    payoutMode: "monthly",
    claimAge,
    isOverridden,
  };
}

/**
 * Compute Taiwan National Pension Old-Age Benefit (國民年金老年年金).
 * Enforces Formula B whenever Labor Insurance Old-Age Pension is also enabled,
 * and emits the 15-year combined eligibility hint when appropriate.
 */
export function computeNationalPension(
  config: NationalPensionConfig,
  laborInsurance?: LaborInsuranceConfig | null,
): NationalPensionResult {
  if (!config.enabled) {
    return {
      enabled: false,
      effectiveYears: 0,
      formulaAMonthly: 0,
      formulaBMonthly: 0,
      effectiveFormula: null,
      formulaLockedToBByLaborInsurance: false,
      combined15YearEligibleHint: false,
      combinedYears: 0,
      monthlyAmount: 0,
      isOverridden: false,
    };
  }

  const effectiveYears = Math.max(
    0,
    (config.accumulatedYears || 0) + (config.futureContributeYears || 0),
  );
  const insuredBase = Math.max(0, config.monthlyInsuredBase || 0);
  const supplement = Math.max(0, config.formulaASupplement || 0);

  const formulaAMonthly = Math.round(
    insuredBase * effectiveYears * 0.0065 + supplement,
  );
  const formulaBMonthly = Math.round(insuredBase * effectiveYears * 0.013);

  const laborEnabled = Boolean(laborInsurance?.enabled);
  const laborYears = laborEnabled
    ? Math.max(
        0,
        (laborInsurance?.accumulatedYears || 0) +
          (laborInsurance?.futureContributeYears || 0),
      )
    : 0;
  const combinedYears = laborYears + effectiveYears;
  const combined15YearEligibleHint =
    effectiveYears > 0 &&
    laborEnabled &&
    laborYears < 15 &&
    combinedYears >= 15;

  let effectiveFormula: "A" | "B";
  if (laborEnabled) {
    effectiveFormula = "B";
  } else if (config.formulaMode === "A") {
    effectiveFormula = "A";
  } else if (config.formulaMode === "B") {
    effectiveFormula = "B";
  } else {
    effectiveFormula = formulaAMonthly >= formulaBMonthly ? "A" : "B";
  }

  const isOverridden =
    typeof config.manualMonthlyOverride === "number" &&
    Number.isFinite(config.manualMonthlyOverride);

  const formulaResult =
    effectiveFormula === "B" ? formulaBMonthly : formulaAMonthly;

  return {
    enabled: true,
    effectiveYears,
    formulaAMonthly,
    formulaBMonthly,
    effectiveFormula,
    formulaLockedToBByLaborInsurance: laborEnabled,
    combined15YearEligibleHint,
    combinedYears,
    monthlyAmount: isOverridden
      ? Math.max(0, Math.round(config.manualMonthlyOverride as number))
      : formulaResult,
    isOverridden,
  };
}
