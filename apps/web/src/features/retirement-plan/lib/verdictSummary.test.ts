import { describe, expect, it } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { buildLoanCashflowSchedule } from "./loanCashflow";
import { runRetirementProjection } from "./projectionEngine";
import { buildRetirementVerdict } from "./verdictSummary";

function makeProjection(
  overrides: Partial<ReturnType<typeof createDefaultRetirementPlan>> = {},
  liquidPoolTwd = 2_000_000,
) {
  const plan = {
    ...createDefaultRetirementPlan(1),
    birth_year: 1990,
    target_retirement_age: 60,
    life_expectancy_age: 90,
    post_retire_monthly_expense: 40_000,
    pre_retire_monthly_contribution: 15_000,
    ...overrides,
  };
  const projection = runRetirementProjection({
    plan,
    assetPool: {
      tanks: [],
      instruments: [],
      sharedBooks: [],
      externalAssets: [],
      selectedTanksTwd: 0,
      selectedInstrumentsTwd: liquidPoolTwd,
      selectedBooksTwd: 0,
      externalAssetsTwd: 0,
      liquidPoolTwd,
      missingRateCurrencies: [],
    },
    loanSchedule: buildLoanCashflowSchedule({
      loans: [],
      rates: { TWD: 1 },
      birthYear: plan.birth_year,
      currentYear: 2026,
      maxYear: 2080,
    }),
    events: [],
    currentYear: 2026,
  });
  return { plan, projection };
}

describe("buildRetirementVerdict", () => {
  it("flags quick-start guide when liquid pool and monthly contribution are both 0", () => {
    const { plan, projection } = makeProjection(
      { pre_retire_monthly_contribution: 0 },
      0,
    );
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.showQuickStartGuide).toBe(true);
    expect(verdict.variant).toBe("living_depletes");
    expect(verdict.tone).toBe("warning");
  });

  it("returns already_retired when current age >= target retirement age and funds last", () => {
    const { plan, projection } = makeProjection(
      { birth_year: 1960, target_retirement_age: 65, life_expectancy_age: 85 },
      25_000_000,
    );
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.showQuickStartGuide).toBe(false);
    expect(verdict.tone).toBe("positive");
    expect(verdict.variant).toBe("already_retired");
    expect(verdict.params.endingTwd).toBeGreaterThan(0);
  });

  it("returns living_depletes instead of pension_covered when funds deplete before pension claim age", () => {
    const { plan, projection } = makeProjection(
      {
        birth_year: 1986,
        target_retirement_age: 45,
        life_expectancy_age: 90,
        deduct_pensions_from_target: true,
        post_retire_monthly_expense: 30_000,
        pre_retire_monthly_contribution: 0,
        labor_insurance: {
          enabled: true,
          accumulatedYears: 15,
          futureContributeYears: 5,
          avgMonthlySalary: 45_800,
          claimAge: 65,
          haircutPct: 100,
          manualMonthlyOverride: 35_000,
        },
      },
      1_000_000,
    );
    expect(projection.pensionFullyCoversTarget).toBe(true);
    expect(projection.depletionAge).not.toBeNull();
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.tone).toBe("warning");
    expect(verdict.variant).toBe("living_depletes");
  });

  it("uses passive_met instead of pension_covered when passive_income target is covered by pensions", () => {
    const { plan, projection } = makeProjection({
      target_mode: "passive_income",
      target_monthly_passive_income_twd: 20_000,
      deduct_pensions_from_target: true,
      labor_insurance: {
        enabled: true,
        accumulatedYears: 20,
        futureContributeYears: 15,
        avgMonthlySalary: 45_800,
        claimAge: 65,
        haircutPct: 100,
        manualMonthlyOverride: 25_000,
      },
    });
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.tone).toBe("positive");
    expect(verdict.variant).toBe("passive_met");
  });

  it("hides quick-start guide when labor pension balance makes currentPoolTwd > 0 even if liquidPoolTwd and contributions are 0", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      pre_retire_monthly_contribution: 0,
      labor_pension: {
        ...createDefaultRetirementPlan(1).labor_pension,
        enabled: true,
        currentBalance: 500_000,
      },
    };
    const projection = runRetirementProjection({
      plan,
      assetPool: {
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
      },
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: plan.birth_year,
        currentYear: 2026,
        maxYear: 2080,
      }),
      events: [],
      currentYear: 2026,
    });
    expect(projection.liquidPoolTwd).toBe(0);
    expect(projection.currentPoolTwd).toBe(500_000);
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.showQuickStartGuide).toBe(false);
  });

  it("computes living_shortfall gap using liquidPoolTwd", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1990,
      target_retirement_age: 88,
      life_expectancy_age: 90,
      post_retire_monthly_expense: 120_000,
      pre_retire_monthly_contribution: 5_000,
    };
    const projection = runRetirementProjection({
      plan,
      assetPool: {
        tanks: [],
        instruments: [],
        sharedBooks: [],
        externalAssets: [
          {
            id: "ext-1",
            name: "保單",
            category: "insurance",
            current_value_twd: 1_000_000,
            expected_return_pct: 2,
            note: "",
            is_deleted: 0,
            updated_at: 1,
          },
        ],
        selectedTanksTwd: 0,
        selectedInstrumentsTwd: 1_000_000,
        selectedBooksTwd: 0,
        externalAssetsTwd: 1_000_000,
        liquidPoolTwd: 1_000_000,
        missingRateCurrencies: [],
      },
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: plan.birth_year,
        currentYear: 2026,
        maxYear: 2080,
      }),
      events: [],
      currentYear: 2026,
    });
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.variant).toBe("living_shortfall");
    expect(verdict.params.gapTwd).toBe(
      Math.round(projection.fireTargetTwd - projection.liquidPoolTwd),
    );
  });

  it("returns pension_covered when deducted pensions fully cover monthly expense", () => {
    const { plan, projection } = makeProjection({
      deduct_pensions_from_target: true,
      post_retire_monthly_expense: 20_000,
      labor_insurance: {
        enabled: true,
        accumulatedYears: 20,
        futureContributeYears: 15,
        avgMonthlySalary: 45_800,
        claimAge: 65,
        haircutPct: 100,
        manualMonthlyOverride: 25_000,
      },
    });
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.tone).toBe("positive");
    expect(verdict.variant).toBe("pension_covered");
    expect(verdict.params.monthlyPensionTwd).toBeGreaterThanOrEqual(20_000);
  });

  it("returns living_on_track when target is reached and funds do not deplete", () => {
    const { plan, projection } = makeProjection(
      {
        pre_retire_monthly_contribution: 40_000,
        post_retire_monthly_expense: 35_000,
      },
      5_000_000,
    );
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.tone).toBe("positive");
    expect(verdict.variant).toBe("living_on_track");
    expect(verdict.params.achievableAge).toBeDefined();
  });

  it("returns living_shortfall when target is never reached in horizon yet no depletion", () => {
    const { plan, projection } = makeProjection(
      {
        pre_retire_monthly_contribution: 5_000,
        post_retire_monthly_expense: 120_000,
        target_retirement_age: 88,
        life_expectancy_age: 90,
      },
      1_000_000,
    );
    const verdict = buildRetirementVerdict(projection, plan);
    expect(verdict.variant).toBe("living_shortfall");
    expect(verdict.tone).toBe("neutral");
    expect(verdict.params.gapTwd).toBeGreaterThan(0);
  });

  it("handles passive_income met and gap variants", () => {
    const gap = makeProjection(
      {
        target_mode: "passive_income",
        target_monthly_passive_income_twd: 80_000,
        swr_pct: 4,
      },
      6_000_000,
    );
    const gapVerdict = buildRetirementVerdict(gap.projection, gap.plan);
    expect(gapVerdict.variant).toBe("passive_gap");
    expect(gapVerdict.tone).toBe("neutral");
    expect(gapVerdict.params.monthlyPassiveTwd).toBe(20_000);
    expect(gapVerdict.params.gapTwd).toBe(60_000);

    const met = makeProjection(
      {
        target_mode: "passive_income",
        target_monthly_passive_income_twd: 50_000,
        swr_pct: 4,
      },
      18_000_000,
    );
    const metVerdict = buildRetirementVerdict(met.projection, met.plan);
    expect(metVerdict.variant).toBe("passive_met");
    expect(metVerdict.tone).toBe("positive");
  });

  it("handles final_asset met and gap variants", () => {
    const met = makeProjection(
      {
        target_mode: "final_asset",
        target_final_asset_twd: 5_000_000,
        final_asset_checkpoint: "life_expectancy",
        pre_retire_monthly_contribution: 30_000,
      },
      10_000_000,
    );
    const metVerdict = buildRetirementVerdict(met.projection, met.plan);
    expect(metVerdict.variant).toBe("final_met");
    expect(metVerdict.tone).toBe("positive");
    expect(metVerdict.params.checkpoint).toBe("life_expectancy");

    const gap = makeProjection(
      {
        target_mode: "final_asset",
        target_final_asset_twd: 100_000_000,
        final_asset_checkpoint: "retirement_age",
        pre_retire_monthly_contribution: 5_000,
      },
      1_000_000,
    );
    const gapVerdict = buildRetirementVerdict(gap.projection, gap.plan);
    expect(gapVerdict.variant).toBe("final_gap");
    expect(gapVerdict.params.checkpoint).toBe("retirement_age");
    expect(gapVerdict.params.gapTwd).toBeGreaterThan(0);
  });
});
