import { describe, expect, it } from "vitest";
import { buildDualSavingsContext } from "@/features/month-report/lib/dualSavings";
import { monthReportSummary } from "@/features/month-report/lib/monthReportSummary";
import type { GroupConfig } from "@/features/month-report/report.types";

/** 與 `MobileLedgerCards.test.tsx` 相同分群（SC-001）。 */
const cardGroups: GroupConfig[] = [
  {
    groupName: "日常支出",
    subGroups: [
      { id: "c_food", name: "餐飲" },
      { id: "c_transport", name: "交通" },
    ],
  },
  {
    groupName: "固定薪資",
    subGroups: [{ id: "c_salary", name: "本業薪資" }],
  },
];

const salaryOnly: GroupConfig[] = [
  {
    groupName: "薪資明細",
    subGroups: [
      { id: "pay", name: "薪資" },
      {
        id: "summary-薪資",
        name: "*合計",
        isSummary: true,
        formula: (d) => d.pay || 0,
      },
    ],
  },
];

describe("monthReportSummary", () => {
  it("有收支：結餘／收入／支出／儲蓄率與手機卡片 8 月相同", () => {
    const s = monthReportSummary(cardGroups, {
      c_food: -8000,
      c_transport: -2000,
      c_salary: 50000,
    });
    expect(s.totalIncome).toBe(50000);
    expect(s.totalExpense).toBe(10000);
    expect(s.netBalance).toBe(40000);
    expect(s.savingsRate).toBe(80);
  });

  it("僅支出：結餘為負、儲蓄率 null", () => {
    const s = monthReportSummary(cardGroups, {
      c_food: -8000,
      c_transport: -2000,
    });
    expect(s.totalIncome).toBe(0);
    expect(s.totalExpense).toBe(10000);
    expect(s.netBalance).toBe(-10000);
    expect(s.savingsRate).toBeNull();
  });

  it("僅收入：結餘等於總收入、儲蓄率 100", () => {
    const s = monthReportSummary(salaryOnly, { pay: 12000 });
    expect(s.totalIncome).toBe(12000);
    expect(s.totalExpense).toBe(0);
    expect(s.netBalance).toBe(12000);
    expect(s.savingsRate).toBe(100);
  });

  it("空月：三金額 0、儲蓄率 null", () => {
    const s = monthReportSummary(cardGroups, {});
    expect(s.totalIncome).toBe(0);
    expect(s.totalExpense).toBe(0);
    expect(s.netBalance).toBe(0);
    expect(s.savingsRate).toBeNull();
    expect(s.investmentPnl).toBe(0);
  });

  it("投資群組拆出至 investmentPnl，不計入日常總收入／總支出／當月結餘／儲蓄率", () => {
    const groupsWithInvest: GroupConfig[] = [
      ...cardGroups,
      {
        groupName: "投資",
        subGroups: [
          { id: "invest_dividend", name: "股票配息" },
          { id: "invest_realized_loss", name: "已實現虧損" },
        ],
      },
    ];
    const s = monthReportSummary(groupsWithInvest, {
      c_food: -8000,
      c_transport: -2000,
      c_salary: 50000,
      invest_dividend: 2000,
      invest_realized_loss: -25000,
    });
    expect(s.totalIncome).toBe(50000);
    expect(s.totalExpense).toBe(10000);
    expect(s.netBalance).toBe(40000);
    expect(s.savingsRate).toBe(80);
    expect(s.broadSavingsRate).toBe(80);
    expect(s.liquiditySavingsRate).toBe(80);
    expect(s.investmentPnl).toBe(-23000);
  });

  it("accepts optional dualSavingsContext and monthKey to compute broad vs liquidity rates", () => {
    const groups: GroupConfig[] = [
      ...cardGroups,
      {
        groupName: "房貸",
        subGroups: [{ id: "c_mort_prin", name: "房貸本金" }],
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
          payment_amount: 20_000,
          term_months: 120,
          start_date: "2026-01-01",
          end_date: "2036-01-01",
          grace_end_date: null,
          payment_day: 5,
          debit_funding_id: "cash",
          interest_category_id: "c_int",
          principal_category_id: "c_mort_prin",
          fee_category_id: "c_fee",
          debit_from_date: "2026-01-01",
          status: "open",
          note: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    const s = monthReportSummary(
      groups,
      { c_salary: 100_000, c_food: -30_000, c_mort_prin: -20_000 },
      ctx,
      "2026.01",
    );
    expect(s.liquiditySavingsRate).toBe(50);
    expect(s.broadSavingsRate).toBe(70);
    expect(s.savingsBreakdown.mortgagePrincipalTwd).toBe(20_000);
  });
});
