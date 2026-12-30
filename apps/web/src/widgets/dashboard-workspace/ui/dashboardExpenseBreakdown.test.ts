import { describe, expect, it } from "vitest";
import type {
  CategoryGroup,
  CategoryItem,
  Transaction,
} from "@/shared/model/finance/types";
import {
  buildDashboardExpenseBreakdown,
  OTHER_BUCKET_ID,
} from "./dashboardExpenseBreakdown";

const groups: CategoryGroup[] = [
  { id: "g-life", name: "生活", updated_at: 1, is_deleted: 0 },
  { id: "g-sys", name: "系統", updated_at: 1, is_deleted: 0 },
];

const categories: CategoryItem[] = [
  {
    id: "c1",
    name: "餐飲",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c2",
    name: "交通",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c3",
    name: "居住",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c4",
    name: "娛樂",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c5",
    name: "服飾",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c6",
    name: "醫療",
    type: "expense",
    group_id: "g-life",
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c-init",
    name: "初始化",
    type: "expense",
    group_id: "g-sys",
    updated_at: 1,
    is_deleted: 0,
  },
];

function makeTx(over: Partial<Transaction> & { id: string }): Transaction {
  return {
    date: "2026-12-10",
    category_id: "c1",
    amount: -100,
    source_funding_id: "cash",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
    ...over,
  };
}

describe("buildDashboardExpenseBreakdown", () => {
  it("returns empty result when no expenses exist for the month", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [makeTx({ id: "inc", amount: 5000 })],
      categories,
      groups,
      ratesMap: { TWD: 1 },
    });

    expect(result.totalTwd).toBe(0);
    expect(result.items).toEqual([]);
  });

  it("groups top 5 categories and rolls remaining into Remaining summing to 100%", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [
        makeTx({ id: "t1", category_id: "c1", amount: -400 }),
        makeTx({ id: "t2", category_id: "c2", amount: -300 }),
        makeTx({ id: "t3", category_id: "c3", amount: -150 }),
        makeTx({ id: "t4", category_id: "c4", amount: -80 }),
        makeTx({ id: "t5", category_id: "c5", amount: -40 }),
        makeTx({ id: "t6", category_id: "c6", amount: -30 }),
        // Excluded system category should not affect totals
        makeTx({ id: "t-sys", category_id: "c-init", amount: -9999 }),
        // Different month ignored
        makeTx({
          id: "t-prev",
          date: "2026-11-15",
          category_id: "c1",
          amount: -500,
        }),
      ],
      categories,
      groups,
      ratesMap: { TWD: 1 },
      otherLabel: "Remaining",
      uncategorizedLabel: "Uncategorized",
    });

    expect(result.totalTwd).toBe(1000);
    expect(result.items).toHaveLength(6);
    expect(result.items.slice(0, 5).map((i) => i.id)).toEqual([
      "c1",
      "c2",
      "c3",
      "c4",
      "c5",
    ]);
    const other = result.items[5];
    expect(other?.id).toBe(OTHER_BUCKET_ID);
    expect(other?.label).toBe("Remaining");
    expect(other?.isOther).toBe(true);
    expect(other?.amountTwd).toBe(30);
    const pctSum = result.items.reduce((sum, i) => sum + i.percent, 0);
    expect(pctSum).toBe(100);
  });

  it("shows all 5 categories without a Remaining bucket when exactly 5 categories exist", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [
        makeTx({ id: "t1", category_id: "c1", amount: -300 }),
        makeTx({ id: "t2", category_id: "c2", amount: -250 }),
        makeTx({ id: "t3", category_id: "c3", amount: -200 }),
        makeTx({ id: "t4", category_id: "c4", amount: -150 }),
        makeTx({ id: "t5", category_id: "c5", amount: -100 }),
      ],
      categories,
      groups,
      ratesMap: { TWD: 1 },
      otherLabel: "Remaining",
    });

    expect(result.totalTwd).toBe(1000);
    expect(result.items).toHaveLength(5);
    expect(result.items.some((i) => i.isOther)).toBe(false);
    expect(result.items.reduce((sum, i) => sum + i.percent, 0)).toBe(100);
  });

  it("formats active group labels as Group - Category, keeps plain name when group missing or deleted, and uses uncategorizedLabel", () => {
    const localGroups: CategoryGroup[] = [
      { id: "g-active", name: "生活", updated_at: 1, is_deleted: 0 },
      { id: "g-del", name: "已刪分類", updated_at: 1, is_deleted: 1 },
    ];
    const localCats: CategoryItem[] = [
      {
        id: "c-grouped",
        name: "餐飲",
        type: "expense",
        group_id: "g-active",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "c-missing-group",
        name: "雜支",
        type: "expense",
        group_id: "g-missing",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "c-deleted-group",
        name: "舊科目",
        type: "expense",
        group_id: "g-del",
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [
        makeTx({ id: "t1", category_id: "c-grouped", amount: -500 }),
        makeTx({ id: "t2", category_id: "c-missing-group", amount: -300 }),
        makeTx({ id: "t3", category_id: "c-deleted-group", amount: -150 }),
        makeTx({ id: "t4", category_id: "", amount: -50 }),
      ],
      categories: localCats,
      groups: localGroups,
      ratesMap: { TWD: 1 },
      uncategorizedLabel: "未分類",
    });

    expect(result.items.map((i) => i.label)).toEqual([
      "生活 - 餐飲",
      "雜支",
      "舊科目",
      "未分類",
    ]);
  });

  it("handles rounding so percentages sum to exactly 100% for uneven 3-way split", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [
        makeTx({ id: "t1", category_id: "c1", amount: -100 }),
        makeTx({ id: "t2", category_id: "c2", amount: -100 }),
        makeTx({ id: "t3", category_id: "c3", amount: -100 }),
      ],
      categories,
      groups,
      ratesMap: { TWD: 1 },
    });

    expect(result.items).toHaveLength(3);
    expect(result.items.reduce((sum, i) => sum + i.percent, 0)).toBe(100);
  });

  it("converts foreign currency expenses to TWD using locked or global rate", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [
        makeTx({
          id: "t-usd",
          category_id: "c1",
          amount: -30,
          currency: "USD",
          exchange_rate: 0.03,
        }),
        makeTx({ id: "t-twd", category_id: "c2", amount: -1000 }),
      ],
      categories,
      groups,
      ratesMap: { TWD: 1, USD: 0.032 },
    });

    expect(result.totalTwd).toBe(2000);
    expect(result.items[0]?.amountTwd).toBe(1000);
    expect(result.items[1]?.amountTwd).toBe(1000);
  });

  it("falls back to recentCashTx when local transactions are empty and deduplicates by id", () => {
    const result = buildDashboardExpenseBreakdown({
      monthKey: "2026-12",
      transactions: [makeTx({ id: "dup", category_id: "c1", amount: -300 })],
      recentCashTx: [
        {
          id: "dup",
          date: "2026-12-10",
          amount: -300,
          currency: "TWD",
          category_id: "c1",
          category_name: "餐飲",
          kind: "cash",
        },
        {
          id: "r1",
          date: "2026-12-12",
          amount: -700,
          currency: "TWD",
          category_id: "c-remote",
          category_name: "旅遊",
          kind: "cash",
        },
        {
          id: "r-sys",
          date: "2026-12-12",
          amount: -5000,
          currency: "TWD",
          category_id: "c-init",
          category_name: "初始化",
          kind: "cash",
        },
      ],
      categories,
      groups,
      ratesMap: { TWD: 1 },
    });

    expect(result.totalTwd).toBe(1000);
    expect(
      result.items.map((i) => ({ label: i.label, pct: i.percent })),
    ).toEqual([
      { label: "旅遊", pct: 70 },
      { label: "生活 - 餐飲", pct: 30 },
    ]);
  });
});
