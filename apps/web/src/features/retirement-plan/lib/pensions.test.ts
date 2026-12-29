import { describe, expect, it } from "vitest";
import {
  DEFAULT_LABOR_INSURANCE_CONFIG,
  DEFAULT_LABOR_PENSION_CONFIG,
  DEFAULT_NATIONAL_PENSION_CONFIG,
} from "@/shared/model/finance/types";
import {
  computeLaborInsurancePension,
  computeLaborPensionProjection,
  computeNationalPension,
} from "./pensions";

describe("Taiwan three-pillar pension calculators", () => {
  it("calculates Labor Insurance Formula B with early/delayed adjustment and haircut", () => {
    const res = computeLaborInsurancePension({
      ...DEFAULT_LABOR_INSURANCE_CONFIG,
      enabled: true,
      accumulatedYears: 10,
      futureContributeYears: 15, // 25 total
      avgMonthlySalary: 45800,
      claimAge: 65,
      haircutPct: 100,
    });
    expect(res.formulaMonthly).toBe(Math.round(45800 * 25 * 0.0155));
    expect(res.monthlyAmount).toBe(res.formulaMonthly);

    const delayed = computeLaborInsurancePension({
      ...DEFAULT_LABOR_INSURANCE_CONFIG,
      enabled: true,
      accumulatedYears: 20,
      futureContributeYears: 0,
      avgMonthlySalary: 40000,
      claimAge: 70, // +20%
      haircutPct: 80,
    });
    expect(delayed.adjustmentFactor).toBeCloseTo(1.2);
    expect(delayed.monthlyAmount).toBe(
      Math.round(40000 * 20 * 0.0155 * 1.2 * 0.8),
    );
  });

  it("projects Labor Pension individual account for both monthly annuity and lump sum", () => {
    const monthly = computeLaborPensionProjection(
      {
        ...DEFAULT_LABOR_PENSION_CONFIG,
        enabled: true,
        currentBalance: 100000,
        monthlySalary: 50000,
        employerRatePct: 6,
        voluntaryRatePct: 6, // total 12% = 6000/mo = 72000/yr
        expectedReturnPct: 0,
        futureContributeYears: 10,
        claimAge: 60,
        payoutMode: "monthly",
        annuityYears: 20,
      },
      50,
    );
    expect(monthly.projectedAccountBalanceAtClaim).toBe(100000 + 72000 * 10);
    expect(monthly.monthlyAmount).toBe(Math.round(820000 / 240));
    expect(monthly.lumpSumAmount).toBe(0);

    const lump = computeLaborPensionProjection(
      {
        ...DEFAULT_LABOR_PENSION_CONFIG,
        enabled: true,
        currentBalance: 500000,
        monthlySalary: 40000,
        employerRatePct: 6,
        voluntaryRatePct: 0,
        expectedReturnPct: 4,
        futureContributeYears: 5,
        claimAge: 60,
        payoutMode: "lump_sum",
      },
      55,
    );
    expect(lump.monthlyAmount).toBe(0);
    expect(lump.lumpSumAmount).toBe(lump.projectedAccountBalanceAtClaim);
  });

  it("enforces National Pension Formula B when Labor Insurance is enabled and flags combined 15-year threshold", () => {
    const li = {
      ...DEFAULT_LABOR_INSURANCE_CONFIG,
      enabled: true,
      accumulatedYears: 8,
      futureContributeYears: 2, // 10 < 15
    };
    const np = computeNationalPension(
      {
        ...DEFAULT_NATIONAL_PENSION_CONFIG,
        enabled: true,
        accumulatedYears: 6,
        futureContributeYears: 0, // 10 + 6 = 16 >= 15
        monthlyInsuredBase: 21103,
        formulaMode: "A", // user picked A, must auto-lock to B!
        formulaASupplement: 4049,
      },
      li,
    );

    expect(np.formulaLockedToBByLaborInsurance).toBe(true);
    expect(np.effectiveFormula).toBe("B");
    expect(np.combined15YearEligibleHint).toBe(true);
    expect(np.combinedYears).toBe(16);
    expect(np.monthlyAmount).toBe(Math.round(21103 * 6 * 0.013));
  });

  it("chooses Formula A vs B automatically when Labor Insurance is off", () => {
    const npOnly = computeNationalPension(
      {
        ...DEFAULT_NATIONAL_PENSION_CONFIG,
        enabled: true,
        accumulatedYears: 5,
        futureContributeYears: 0,
        monthlyInsuredBase: 21103,
        formulaMode: "auto",
        formulaASupplement: 4049,
      },
      { ...DEFAULT_LABOR_INSURANCE_CONFIG, enabled: false },
    );

    expect(npOnly.formulaLockedToBByLaborInsurance).toBe(false);
    expect(npOnly.effectiveFormula).toBe("A");
    expect(npOnly.monthlyAmount).toBe(npOnly.formulaAMonthly);
  });
});
