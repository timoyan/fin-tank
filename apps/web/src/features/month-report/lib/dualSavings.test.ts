import { describe, expect, it } from "vitest";
import {
  buildDualSavingsContext,
  computeDualSavingsMonth,
} from "@/features/month-report/lib/dualSavings";
import type { GroupConfig } from "@/features/month-report/report.types";
import {
  type CategoryItem,
  createDefaultRetirementPlan,
  type Loan,
  type RetirementPlan,
} from "@/shared/model/finance/types";

function makeLoan(partial: Partial<Loan> & Pick<Loan, "id">): Loan {
  return {
    name: partial.id,
    kind: "mortgage",
    currency: "TWD",
    original_principal: 1_000_000,
    balance: 800_000,
    payment_amount: 20_000,
    term_months: 120,
    start_date: "2026-01-01",
    end_date: "2036-01-01",
    grace_end_date: null,
    payment_day: 5,
    debit_funding_id: "cash1",
    interest_category_id: "cat_int",
    principal_category_id: "cat_prin",
    fee_category_id: "cat_fee",
    debit_from_date: "2026-01-01",
    status: "open",
    note: null,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function makeCategory(
  partial: Partial<CategoryItem> & Pick<CategoryItem, "id" | "name">,
): CategoryItem {
  return {
    group_id: "g1",
    type: "expense",
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function makePlan(overrides?: Partial<RetirementPlan>): RetirementPlan {
  return {
    ...createDefaultRetirementPlan(1),
    labor_pension: {
      enabled: true,
      currentBalance: 0,
      balanceAsOfDate: "",
      monthlySalary: 100_000,
      employerRatePct: 6,
      voluntaryRatePct: 6,
      expectedReturnPct: 4,
      futureContributeYears: 10,
      claimAge: 60,
      payoutMode: "monthly",
      annuityYears: 20,
      manualMonthlyOverride: null,
    },
    updated_at: 10,
    is_deleted: 0,
    ...overrides,
  };
}

describe("dualSavings", () => {
  const baseGroups: GroupConfig[] = [
    {
      groupName: "薪資明細",
      subGroups: [
        { id: "cat_salary", name: "本薪" },
        { id: "cat_pension_deduct", name: "勞退自提" },
      ],
    },
    {
      groupName: "日常支出",
      subGroups: [
        { id: "cat_food", name: "餐飲" },
        { id: "cat_pension_exp", name: "勞退自提（獨立）" },
      ],
    },
    {
      groupName: "房貸與負債",
      subGroups: [
        { id: "cat_mortgage_prin", name: "房貸本金" },
        { id: "cat_mortgage_int", name: "房貸利息" },
        { id: "cat_car_prin", name: "車貸本金" },
      ],
    },
    {
      groupName: "投資",
      subGroups: [
        { id: "cat_invest_div", name: "股票配息" },
        { id: "cat_invest_ignored", name: "勞退自提" },
      ],
    },
  ];

  it("matches broad and liquidity rates identically when no mortgage or pension exists (SC-004)", () => {
    const ctx = buildDualSavingsContext({});
    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: { cat_salary: 80_000, cat_food: -30_000 },
      totalIncome: 80_000,
      totalExpense: 30_000,
      context: ctx,
      monthKey: "2026.01",
    });

    expect(res.liquiditySavingsRate).toBeCloseTo(62.5, 4);
    expect(res.broadSavingsRate).toBeCloseTo(62.5, 4);
    expect(res.breakdown).toEqual({
      liquiditySavingsTwd: 50_000,
      cashRetentionTwd: 50_000,
      investNetTwd: 0,
      mortgagePrincipalTwd: 0,
      voluntaryPensionTwd: 0,
      voluntaryPensionSource: "none",
      broadSavingsTwd: 50_000,
      liquidityIncomeTwd: 80_000,
      broadIncomeTwd: 80_000,
    });
  });

  it("returns null rates when income denominator <= 0", () => {
    const ctx = buildDualSavingsContext({
      retirementPlans: [makePlan()],
    });
    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: { cat_food: -12_000 },
      totalIncome: 0,
      totalExpense: 12_000,
      context: ctx,
      monthKey: "2026.01",
    });
    expect(res.liquiditySavingsRate).toBeNull();
    expect(res.broadSavingsRate).toBeNull();
    expect(res.breakdown.voluntaryPensionSource).toBe("none");
    expect(res.breakdown.voluntaryPensionTwd).toBe(0);
  });

  it("handles negative liquidity with positive broad savings via mortgage prepayment and salary-group pension", () => {
    const ctx = buildDualSavingsContext({
      loans: [
        makeLoan({
          id: "l_mort",
          kind: "mortgage",
          status: "paid_off",
          principal_category_id: "cat_mortgage_prin",
        }),
        makeLoan({
          id: "l_car",
          kind: "other",
          principal_category_id: "cat_car_prin",
        }),
      ],
      categories: [
        makeCategory({ id: "cat_pension_deduct", name: "勞退自提" }),
        makeCategory({ id: "cat_invest_ignored", name: "勞退自提" }),
      ],
      investRows: [
        {
          instrumentId: "inst1",
          label: "0050",
          monthSpend: { "2026.03": 10_000 },
          monthSell: { "2026.03": 0 },
          monthNet: { "2026.03": 10_000 },
        },
      ],
    });

    // Salary gross 100,000 - 6,000 pension deduction => 94,000 net income
    // Expenses: 20,000 food + 80,000 lump-sum mortgage principal + 10,000 car principal = 110,000
    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: {
        cat_salary: 100_000,
        cat_pension_deduct: -6_000,
        cat_food: -20_000,
        cat_mortgage_prin: -80_000,
        cat_car_prin: -10_000,
        cat_invest_ignored: -5_000, // excluded because under 投資 group
      },
      totalIncome: 94_000,
      totalExpense: 110_000,
      context: ctx,
      monthKey: "2026.03",
    });

    // Liquidity: 94,000 - 110,000 = -16,000
    // Cash retention: -16,000 - 10,000 = -26,000 (cashRetention + investNet === -16,000)
    // Broad savings: -16,000 + 80,000 (mortgage only, car excluded) + 6,000 = 70,000
    // Broad income: 94,000 + 6,000 = 100,000 (no double-count, no >100% distortion)
    expect(res.breakdown.liquiditySavingsTwd).toBe(-16_000);
    expect(res.breakdown.cashRetentionTwd).toBe(-26_000);
    expect(res.breakdown.investNetTwd).toBe(10_000);
    expect(res.breakdown.mortgagePrincipalTwd).toBe(80_000);
    expect(res.breakdown.voluntaryPensionTwd).toBe(6_000);
    expect(res.breakdown.voluntaryPensionSource).toBe("transaction");
    expect(res.breakdown.broadSavingsTwd).toBe(70_000);
    expect(res.breakdown.liquidityIncomeTwd).toBe(94_000);
    expect(res.breakdown.broadIncomeTwd).toBe(100_000);
    expect(res.liquiditySavingsRate).toBeCloseTo((-16_000 / 94_000) * 100, 4);
    expect(res.broadSavingsRate).toBeCloseTo(70, 4);
  });

  it("does not add standalone expense 勞退自提 to broadIncomeTwd", () => {
    const ctx = buildDualSavingsContext({
      categories: [
        makeCategory({ id: "cat_pension_exp", name: "勞退自提（獨立）" }),
      ],
    });
    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: {
        cat_salary: 100_000,
        cat_food: -20_000,
        cat_pension_exp: -6_000,
      },
      totalIncome: 100_000,
      totalExpense: 26_000,
      context: ctx,
      monthKey: "2026.04",
    });

    expect(res.breakdown.liquiditySavingsTwd).toBe(74_000);
    expect(res.breakdown.voluntaryPensionTwd).toBe(6_000);
    expect(res.breakdown.broadSavingsTwd).toBe(80_000);
    expect(res.breakdown.broadIncomeTwd).toBe(100_000);
    expect(res.liquiditySavingsRate).toBeCloseTo(74, 4);
    expect(res.broadSavingsRate).toBeCloseTo(80, 4);
  });

  it("applies retirement plan fallback on income-positive months when no 勞退自提 tx exists", () => {
    const ctx = buildDualSavingsContext({
      retirementPlans: [
        makePlan({ id: "old", updated_at: 5 }),
        makePlan({
          id: "latest",
          updated_at: 20,
          labor_pension: {
            ...createDefaultRetirementPlan(1).labor_pension,
            enabled: true,
            monthlySalary: 80_000,
            voluntaryRatePct: 6,
          },
        }),
      ],
    });

    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: { cat_salary: 75_200, cat_food: -25_200 },
      totalIncome: 75_200,
      totalExpense: 25_200,
      context: ctx,
      monthKey: "2026.05",
    });

    // Fallback: 80,000 * 6% = 4,800
    // broadIncome = 75,200 + 4,800 = 80,000
    // broadSavings = 50,000 + 4,800 = 54,800 => 68.5%
    expect(res.breakdown.voluntaryPensionTwd).toBe(4_800);
    expect(res.breakdown.voluntaryPensionSource).toBe("retirement_plan");
    expect(res.breakdown.broadIncomeTwd).toBe(80_000);
    expect(res.breakdown.broadSavingsTwd).toBe(54_800);
    expect(res.broadSavingsRate).toBeCloseTo(68.5, 4);
  });

  it("offsets net-sell equity proceeds in cashRetentionTwd so liquiditySavingsTwd stays exact", () => {
    const ctx = buildDualSavingsContext({
      investRows: [
        {
          instrumentId: "inst1",
          label: "2330",
          monthSpend: { "2026.06": 5_000 },
          monthSell: { "2026.06": 25_000 },
          monthNet: { "2026.06": -20_000 },
        },
      ],
    });
    const res = computeDualSavingsMonth({
      groupsConfig: baseGroups,
      monthData: { cat_salary: 60_000, cat_food: -30_000 },
      totalIncome: 60_000,
      totalExpense: 30_000,
      context: ctx,
      monthKey: "2026.06",
    });

    expect(res.breakdown.investNetTwd).toBe(-20_000);
    expect(res.breakdown.cashRetentionTwd).toBe(50_000);
    expect(res.breakdown.cashRetentionTwd + res.breakdown.investNetTwd).toBe(
      res.breakdown.liquiditySavingsTwd,
    );
  });
});
