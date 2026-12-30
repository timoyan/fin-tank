import { describe, expect, it } from "vitest";
import { setLocale } from "@/shared/i18n";
import { buildDualSavingsContext } from "../lib/dualSavings";
import type { GroupConfig } from "../report.types";
import {
  calculateExpenseBreakdown,
  calculateYearlyCashflow,
  formatMonthShortLabel,
} from "./cashflowChartData";

describe("cashflowChartData", () => {
  const dummyGroups: GroupConfig[] = [
    {
      groupName: "薪水收入",
      subGroups: [
        {
          id: "cat_salary",
          name: "薪資",
          isSummary: false,
        },
      ],
    },
    {
      groupName: "飲食費用",
      subGroups: [
        {
          id: "cat_food",
          name: "餐飲",
          isSummary: false,
        },
      ],
    },
    {
      groupName: "居住水電",
      subGroups: [
        {
          id: "cat_utility",
          name: "水電",
          isSummary: false,
        },
      ],
    },
  ];

  it("formatMonthShortLabel extracts month correctly", async () => {
    expect(formatMonthShortLabel("2026.01")).toBe("1月");
    expect(formatMonthShortLabel("2026.11")).toBe("11月");
    expect(formatMonthShortLabel("invalid")).toBe("invalid");

    await setLocale("ja");
    expect(formatMonthShortLabel("2026.01")).toBe("1月");
    expect(formatMonthShortLabel("2026.12")).toBe("12月");

    await setLocale("ko");
    expect(formatMonthShortLabel("2026.01")).toBe("1월");
    expect(formatMonthShortLabel("2026.12")).toBe("12월");

    await setLocale("zh-TW");
  });

  it("calculateYearlyCashflow calculates income, expense, and net correctly", () => {
    const months = ["2026.01", "2026.02"];
    const projections = {
      "2026.01": {
        cat_salary: 50000,
        cat_food: -15000,
        cat_utility: -5000,
      },
      "2026.02": {
        cat_salary: 60000,
        cat_food: -20000,
        cat_utility: -5000,
      },
    };

    const result = calculateYearlyCashflow(months, projections, dummyGroups);
    expect(result.totalIncome).toBe(110000);
    expect(result.totalExpense).toBe(45000);
    expect(result.netBalance).toBe(65000);
    expect(result.averageSavingsRate).toBeCloseTo(59.09, 1);
    expect(result.totalInvestmentPnl).toBe(0);
    expect(result.maxBarValue).toBe(60000);

    expect(result.monthsData[0]).toEqual({
      month: "2026.01",
      monthLabel: "1月",
      income: 50000,
      expense: 20000,
      netBalance: 30000,
      savingsRate: 60,
      broadSavingsRate: 60,
      liquiditySavingsRate: 60,
      savingsBreakdown: {
        liquiditySavingsTwd: 30000,
        cashRetentionTwd: 30000,
        investNetTwd: 0,
        mortgagePrincipalTwd: 0,
        voluntaryPensionTwd: 0,
        voluntaryPensionSource: "none",
        broadSavingsTwd: 30000,
        liquidityIncomeTwd: 50000,
        broadIncomeTwd: 50000,
      },
      investmentPnl: 0,
    });
  });

  it("calculateYearlyCashflow rolls up dual savings rates and breakdown across months", () => {
    const groupsWithMortgage: GroupConfig[] = [
      ...dummyGroups,
      {
        groupName: "房貸",
        subGroups: [{ id: "cat_mort_prin", name: "房貸本金" }],
      },
    ];
    const ctx = buildDualSavingsContext({
      loans: [
        {
          id: "l1",
          name: "房貸",
          kind: "mortgage",
          currency: "TWD",
          original_principal: 1_000_000,
          balance: 900_000,
          payment_amount: 15_000,
          term_months: 120,
          start_date: "2026-01-01",
          end_date: "2036-01-01",
          grace_end_date: null,
          payment_day: 5,
          debit_funding_id: "cash",
          interest_category_id: "cat_int",
          principal_category_id: "cat_mort_prin",
          fee_category_id: "cat_fee",
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      investRows: [
        {
          instrumentId: "inst1",
          label: "0050",
          monthSpend: { "2026.01": 10000 },
          monthSell: {},
          monthNet: { "2026.01": 10000 },
        },
      ],
    });

    const result = calculateYearlyCashflow(
      ["2026.01", "2026.02"],
      {
        "2026.01": {
          cat_salary: 100000,
          cat_food: -30000,
          cat_mort_prin: -20000,
        },
        "2026.02": {
          cat_salary: 100000,
          cat_food: -40000,
          cat_mort_prin: -20000,
        },
      },
      groupsWithMortgage,
      ctx,
    );

    expect(result.averageLiquiditySavingsRate).toBeCloseTo(45, 4);
    expect(result.averageBroadSavingsRate).toBeCloseTo(65, 4);
    expect(result.yearlySavingsBreakdown.mortgagePrincipalTwd).toBe(40000);
    expect(result.yearlySavingsBreakdown.investNetTwd).toBe(10000);
    expect(result.yearlySavingsBreakdown.cashRetentionTwd).toBe(80000);
    expect(result.yearlySavingsBreakdown.broadSavingsTwd).toBe(130000);
  });

  it("excludes 投資 from operating cashflow and expense breakdown", () => {
    const groupsWithInvest: GroupConfig[] = [
      ...dummyGroups,
      {
        groupName: "投資",
        subGroups: [{ id: "cat_invest_loss", name: "已實現虧損" }],
      },
    ];
    const monthData = {
      cat_salary: 60000,
      cat_food: -15000,
      cat_utility: -5000,
      cat_invest_loss: -40000,
    };

    const yearly = calculateYearlyCashflow(
      ["2026.01"],
      { "2026.01": monthData },
      groupsWithInvest,
    );
    expect(yearly.totalIncome).toBe(60000);
    expect(yearly.totalExpense).toBe(20000);
    expect(yearly.netBalance).toBe(40000);
    expect(yearly.totalInvestmentPnl).toBe(-40000);

    const breakdown = calculateExpenseBreakdown(monthData, groupsWithInvest);
    expect(breakdown.totalExpense).toBe(20000);
    expect(breakdown.items.map((i) => i.name)).toEqual([
      "飲食費用",
      "居住水電",
    ]);
  });

  it("calculateExpenseBreakdown computes group percentages sorted by amount", () => {
    const monthData = {
      cat_salary: 100000,
      cat_food: -15000,
      cat_utility: -5000,
    };

    const breakdown = calculateExpenseBreakdown(monthData, dummyGroups);
    expect(breakdown.totalExpense).toBe(20000);
    expect(breakdown.items).toHaveLength(2);
    expect(breakdown.items[0]).toEqual({
      name: "飲食費用",
      amount: 15000,
      percentage: 75,
    });
    expect(breakdown.items[1]).toEqual({
      name: "居住水電",
      amount: 5000,
      percentage: 25,
    });
  });

  it("calculateExpenseBreakdown handles zero expense gracefully", () => {
    const breakdown = calculateExpenseBreakdown({}, dummyGroups);
    expect(breakdown.totalExpense).toBe(0);
    expect(breakdown.items).toHaveLength(0);
  });

  it("calculateYearlyCashflow reconciles mixed transaction and retirement_plan pension months and zero-income rollup", () => {
    const groupsWithPension: GroupConfig[] = [
      {
        groupName: "薪資",
        subGroups: [{ id: "cat_sal", name: "本薪", isSummary: false }],
      },
      {
        groupName: "生活",
        subGroups: [{ id: "cat_food", name: "餐飲", isSummary: false }],
      },
      {
        groupName: "退休",
        subGroups: [{ id: "cat_pen", name: "勞退自提", isSummary: false }],
      },
    ];

    const mixedResult = calculateYearlyCashflow(
      ["2026.01", "2026.02"],
      {
        "2026.01": { cat_sal: 100_000, cat_food: -30_000, cat_pen: -6_000 },
        "2026.02": { cat_sal: 100_000, cat_food: -30_000 },
      },
      groupsWithPension,
      {
        mortgagePrincipalCategoryIds: new Set(),
        voluntaryPensionCategoryIds: new Set(["cat_pen"]),
        fallbackMonthlyVoluntaryPensionTwd: 5_000,
        investNetTwdByMonth: {},
      },
    );

    expect(
      mixedResult.monthsData[0]?.savingsBreakdown.voluntaryPensionSource,
    ).toBe("transaction");
    expect(
      mixedResult.monthsData[1]?.savingsBreakdown.voluntaryPensionSource,
    ).toBe("retirement_plan");
    expect(mixedResult.yearlySavingsBreakdown.voluntaryPensionTwd).toBe(11_000);
    // Transaction source takes precedence over retirement_plan when both exist in the year
    expect(mixedResult.yearlySavingsBreakdown.voluntaryPensionSource).toBe(
      "transaction",
    );

    const zeroIncome = calculateYearlyCashflow(
      ["2026.01", "2026.02"],
      { "2026.01": { cat_food: -10_000 } },
      groupsWithPension,
      {
        mortgagePrincipalCategoryIds: new Set(),
        voluntaryPensionCategoryIds: new Set(["cat_pen"]),
        fallbackMonthlyVoluntaryPensionTwd: 5_000,
        investNetTwdByMonth: {},
      },
    );

    expect(zeroIncome.averageBroadSavingsRate).toBeNull();
    expect(zeroIncome.averageLiquiditySavingsRate).toBeNull();
    expect(zeroIncome.averageSavingsRate).toBeNull();
  });
});
