import { describe, expect, it } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import type { ResolvedAssetPool } from "./assetPool";
import { buildLoanCashflowSchedule } from "./loanCashflow";
import { runRetirementProjection } from "./projectionEngine";

function requireDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined`);
  }
  return value;
}

function emptyPool(
  overrides: Partial<ResolvedAssetPool> = {},
): ResolvedAssetPool {
  return {
    tanks: [],
    instruments: [],
    sharedBooks: [],
    externalAssets: [],
    selectedTanksTwd: 0,
    selectedInstrumentsTwd: 0,
    selectedBooksTwd: 0,
    externalAssetsTwd: 0,
    liquidPoolTwd: 0,
    missingRateCurrencies: [],
    ...overrides,
  };
}

describe("runRetirementProjection", () => {
  it("preserves constant real purchasing power when return rates equal inflation with zero flows", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1990,
      target_retirement_age: 60,
      life_expectancy_age: 65,
      pre_retire_monthly_contribution: 0,
      post_retire_monthly_expense: 0,
      inflation_rate_pct: 3.0,
      cash_return_pct: 3.0,
      invest_pre_return_pct: 3.0,
      invest_post_return_pct: 3.0,
    };

    const res = runRetirementProjection({
      plan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 1_000_000,
        liquidPoolTwd: 1_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2060,
      }),
      events: [],
      currentYear: 2026,
    });

    for (const row of res.rows) {
      expect(row.endTotalReal).toBeCloseTo(1_000_000, 3);
    }
    expect(res.rows[res.rows.length - 1]?.endTotalNominal).toBeGreaterThan(
      1_000_000,
    );
    expect(res.depletionAge).toBeNull();
  });

  it("stops compounding positive return after asset depletion and flags depletion age", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1966, // age 60 in 2026 -> already retiring
      target_retirement_age: 60,
      life_expectancy_age: 70,
      post_retire_monthly_expense: 50000, // 600k/yr
      inflation_rate_pct: 0,
      invest_post_return_pct: 10,
    };

    const res = runRetirementProjection({
      plan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 1_000_000,
        liquidPoolTwd: 1_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1966,
        currentYear: 2026,
        maxYear: 2040,
      }),
      events: [],
      currentYear: 2026,
    });

    expect(res.depletionAge).toBe(61);
    const depletedRows = res.rows.filter((r) => r.age >= 61);
    for (const r of depletedRows) {
      expect(r.investmentReturnNominal).toBe(0);
    }
    expect(res.rows.find((r) => r.age === 61)?.markers).toContain("depleted");
  });

  it("applies phased milestone events, loan payoff release, and Labor Pension lump-sum injection accurately", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1986, // age 40 in 2026
      target_retirement_age: 60,
      life_expectancy_age: 65,
      pre_retire_monthly_contribution: 10000, // 120k/yr
      post_retire_monthly_expense: 40000, // 480k/yr
      inflation_rate_pct: 0,
      invest_pre_return_pct: 0,
      invest_post_return_pct: 0,
      labor_pension: {
        ...createDefaultRetirementPlan(1).labor_pension,
        enabled: true,
        currentBalance: 500000,
        monthlySalary: 50000,
        employerRatePct: 6,
        voluntaryRatePct: 0,
        expectedReturnPct: 0,
        futureContributeYears: 10,
        claimAge: 60,
        payoutMode: "lump_sum" as const,
      },
    };

    const loans = buildLoanCashflowSchedule({
      loans: [
        {
          id: "l1",
          name: "車貸",
          kind: "personal_credit",
          currency: "TWD",
          original_principal: 500000,
          balance: 200000,
          payment_amount: 10000,
          term_months: 60,
          payment_day: 1,
          debit_funding_id: "f1",
          interest_category_id: "c1",
          principal_category_id: "c2",
          fee_category_id: null,
          start_date: "2023-01-01",
          end_date: "2027-12-01", // payoff year 2027 (age 41)
          grace_end_date: null,
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      rates: { TWD: 1 },
      birthYear: 1986,
      currentYear: 2026,
      maxYear: 2060,
    });

    const res = runRetirementProjection({
      plan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 1_000_000,
        liquidPoolTwd: 1_000_000,
      }),
      loanSchedule: loans,
      events: [
        {
          id: "evt_edu",
          name: "子女教育",
          category: "education",
          direction: "outflow",
          frequency: "monthly",
          amount_twd: 10000, // 120k/yr from 40 to 41
          start_age: 40,
          end_age: 41,
          adjust_for_inflation: false,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "evt_reno",
          name: "房屋修繕",
          category: "housing",
          direction: "outflow",
          frequency: "one_time",
          amount_twd: 300000,
          start_age: 50,
          end_age: null,
          adjust_for_inflation: false,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      currentYear: 2026,
    });

    const row40 = requireDefined(
      res.rows.find((r) => r.age === 40),
      "age 40 row",
    );
    const row41 = requireDefined(
      res.rows.find((r) => r.age === 41),
      "age 41 row",
    );
    const row42 = requireDefined(
      res.rows.find((r) => r.age === 42),
      "age 42 row",
    );
    const row50 = requireDefined(
      res.rows.find((r) => r.age === 50),
      "age 50 row",
    );
    const row60 = requireDefined(
      res.rows.find((r) => r.age === 60),
      "age 60 row",
    );

    expect(row40.loanPaymentNominal).toBe(120000);
    expect(row41.markers).toContain("loan_paid_off");
    expect(row42.loanPaymentNominal).toBe(0);
    expect(row40.milestoneNetNominal).toBe(-120000);
    expect(row42.milestoneNetNominal).toBe(0);
    expect(row50.milestoneNetNominal).toBe(-300000);
    expect(row60.markers).toContain("retire");
    expect(row60.markers).toContain("pension_start");
    // 500k + 10 yrs * 36k/yr = 860k injected into pool at 60
    expect(row60.lumpSumInflowNominal).toBe(860000);
  });

  it("scales living_expense target by custom SWR and deducts monthly pensions when enabled", () => {
    const basePlan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1990,
      target_retirement_age: 60,
      life_expectancy_age: 85,
      post_retire_monthly_expense: 60000, // 720k/yr
      swr_pct: 3.0,
      deduct_pensions_from_target: false,
      labor_insurance: {
        ...createDefaultRetirementPlan(1).labor_insurance,
        enabled: true,
        manualMonthlyOverride: 25000,
      },
    };

    const resWithoutOffset = runRetirementProjection({
      plan: basePlan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 6_000_000,
        liquidPoolTwd: 6_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2075,
      }),
      events: [],
      currentYear: 2026,
    });

    // 720,000 * (100 / 3) = 24,000,000
    expect(resWithoutOffset.fireTargetTwd).toBe(24_000_000);
    expect(resWithoutOffset.swrPct).toBe(3.0);
    expect(resWithoutOffset.currentPortfolioMonthlyPassiveTwd).toBe(15000); // 6M * 3% / 12

    const resWithOffset = runRetirementProjection({
      plan: {
        ...basePlan,
        swr_pct: 4.0,
        deduct_pensions_from_target: true,
      },
      assetPool: emptyPool({
        selectedInstrumentsTwd: 6_000_000,
        liquidPoolTwd: 6_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2075,
      }),
      events: [],
      currentYear: 2026,
    });

    // Net gap = 60k - 25k = 35k/mo = 420k/yr -> 420k * 25 = 10,500,000
    expect(resWithOffset.netMonthlyGapAfterPensionsTwd).toBe(35000);
    expect(resWithOffset.fireTargetTwd).toBe(10_500_000);
    expect(resWithOffset.pensionFullyCoversTarget).toBe(false);

    const resFullCovered = runRetirementProjection({
      plan: {
        ...basePlan,
        post_retire_monthly_expense: 20000,
        deduct_pensions_from_target: true,
      },
      assetPool: emptyPool(),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2075,
      }),
      events: [],
      currentYear: 2026,
    });

    expect(resFullCovered.fireTargetTwd).toBe(0);
    expect(resFullCovered.pensionFullyCoversTarget).toBe(true);
    expect(resFullCovered.fireProgressPct).toBe(100);
    expect(resFullCovered.targetAchievedAge).toBe(36);
  });

  it("supports passive_income target mode while keeping simulation outflows tied to living expense", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1986,
      target_retirement_age: 60,
      life_expectancy_age: 80,
      post_retire_monthly_expense: 40000,
      target_mode: "passive_income" as const,
      target_monthly_passive_income_twd: 80000,
      swr_pct: 4.0,
      deduct_pensions_from_target: false,
      inflation_rate_pct: 0,
    };

    const res = runRetirementProjection({
      plan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 6_000_000,
        liquidPoolTwd: 6_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2066,
      }),
      events: [],
      currentYear: 2026,
    });

    // 80k * 12 * 25 = 24,000,000
    expect(res.fireTargetTwd).toBe(24_000_000);
    expect(res.currentPortfolioMonthlyPassiveTwd).toBe(20000); // 6M * 4% / 12
    // Retirement year 60 outflow still reflects living expense 40k*12 = 480,000
    expect(res.rows.find((r) => r.age === 60)?.livingExpenseNominal).toBe(
      480000,
    );
  });

  it("evaluates final_asset checkpoint at retirement_age vs life_expectancy respecting display_mode", () => {
    const basePlan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1986, // age 40 in 2026
      target_retirement_age: 60,
      life_expectancy_age: 75,
      post_retire_monthly_expense: 50000,
      inflation_rate_pct: 2.0,
      invest_pre_return_pct: 6.0,
      invest_post_return_pct: 4.0,
      target_mode: "final_asset" as const,
      target_final_asset_twd: 10_000_000,
      final_asset_checkpoint: "life_expectancy" as const,
      display_mode: "real" as const,
    };

    const resReal = runRetirementProjection({
      plan: basePlan,
      assetPool: emptyPool({
        selectedInstrumentsTwd: 5_000_000,
        liquidPoolTwd: 5_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2061,
      }),
      events: [],
      currentYear: 2026,
    });

    const lastRowReal = requireDefined(
      resReal.rows[resReal.rows.length - 1],
      "last real row",
    );
    expect(resReal.fireTargetTwd).toBe(10_000_000);
    expect(resReal.checkpointProjectedTwd).toBe(
      Math.round(lastRowReal.endTotalReal),
    );
    expect(resReal.checkpointSurplusTwd).toBe(
      Math.round(lastRowReal.endTotalReal) - 10_000_000,
    );

    const resNomRetire = runRetirementProjection({
      plan: {
        ...basePlan,
        display_mode: "nominal",
        final_asset_checkpoint: "retirement_age",
      },
      assetPool: emptyPool({
        selectedInstrumentsTwd: 5_000_000,
        liquidPoolTwd: 5_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2061,
      }),
      events: [],
      currentYear: 2026,
    });

    const retireRow = requireDefined(
      resNomRetire.rows.find((r) => r.age === 60),
      "retire age 60 row",
    );
    expect(resNomRetire.checkpointProjectedTwd).toBe(
      Math.round(retireRow.endTotalNominal),
    );
  });

  it("handles zero target basis and anchors fireProgressPct to liquidPoolTwd", () => {
    const basePlan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1986, // age 40 in 2026
      target_retirement_age: 60,
      life_expectancy_age: 75,
    };

    const zeroExpense = runRetirementProjection({
      plan: {
        ...basePlan,
        target_mode: "living_expense",
        post_retire_monthly_expense: 0,
      },
      assetPool: emptyPool(),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2061,
      }),
      events: [],
      currentYear: 2026,
    });
    expect(zeroExpense.fireTargetTwd).toBe(0);
    expect(zeroExpense.fireProgressPct).toBe(100);
    expect(zeroExpense.targetAchievedAge).toBe(40);

    const zeroPassive = runRetirementProjection({
      plan: {
        ...basePlan,
        target_mode: "passive_income",
        target_monthly_passive_income_twd: 0,
      },
      assetPool: emptyPool(),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2061,
      }),
      events: [],
      currentYear: 2026,
    });
    expect(zeroPassive.fireTargetTwd).toBe(0);
    expect(zeroPassive.fireProgressPct).toBe(100);
    expect(zeroPassive.targetAchievedAge).toBe(40);

    const withLaborPensionBalance = runRetirementProjection({
      plan: {
        ...basePlan,
        target_mode: "living_expense",
        post_retire_monthly_expense: 40_000, // 40k * 12 / 4% = 12,000,000
        swr_pct: 4,
        labor_pension: {
          ...basePlan.labor_pension,
          enabled: true,
          currentBalance: 6_000_000,
          payoutMode: "lump_sum",
        },
      },
      assetPool: emptyPool({
        selectedInstrumentsTwd: 6_000_000,
        liquidPoolTwd: 6_000_000,
      }),
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1986,
        currentYear: 2026,
        maxYear: 2061,
      }),
      events: [],
      currentYear: 2026,
    });
    expect(withLaborPensionBalance.fireTargetTwd).toBe(12_000_000);
    expect(withLaborPensionBalance.currentPoolTwd).toBe(12_000_000);
    expect(withLaborPensionBalance.fireProgressPct).toBe(50);
    expect(withLaborPensionBalance.targetAchievedAge).not.toBe(40);
  });
});
