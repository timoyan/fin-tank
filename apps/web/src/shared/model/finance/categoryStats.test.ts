import { describe, expect, it } from "vitest";
import {
  monthStatsExcludedCategoryIds,
  SYSTEM_CATEGORY_GROUP_NAME,
} from "@/shared/model/finance/categoryStats";
import { getMonthProjection } from "@/shared/model/finance/projections";
import type { SystemState, Transaction } from "@/shared/model/finance/types";

function baseState(over: Partial<SystemState> = {}): SystemState {
  return {
    banks: [],
    fundingLocations: [],
    tankTypes: [],
    groups: [
      {
        id: "g_sys",
        name: SYSTEM_CATEGORY_GROUP_NAME,
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "g_inc",
        name: "薪資明細",
        updated_at: 1,
        is_deleted: 0,
      },
    ],
    categories: [
      {
        id: "cat_init",
        name: "初始化",
        group_id: "g_sys",
        type: "income",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "cat_salary",
        name: "月薪",
        group_id: "g_inc",
        type: "income",
        updated_at: 1,
        is_deleted: 0,
      },
    ],
    transactions: [],
    schedules: [],
    instruments: [],
    positions: [],
    loans: [],
    loanRatePeriods: [],
    ledgers: [],
    ledgerCategories: [],
    ledgerCategoryTemplates: [],
    ledgerExpenses: [],
    ledgerMembers: [],
    ledgerParticipants: [],
    portfolioBooks: [],
    portfolioMembers: [],
    portfolioParticipants: [],
    portfolioCapitalEvents: [],
    rates: { rates: {}, updated_at: 1 },
    last_sync_time: 0,
    ...over,
  } as SystemState;
}

function tx(
  partial: Partial<Transaction> & { category_id: string },
): Transaction {
  return {
    id: partial.id || `tx_${partial.category_id}`,
    date: partial.date || "2026-08-01",
    category_id: partial.category_id,
    amount: partial.amount ?? 1000,
    source_funding_id: partial.source_funding_id || "tank1",
    dest_funding_id: partial.dest_funding_id ?? null,
    description: partial.description || "",
    currency: partial.currency || "TWD",
    exchange_rate: 1,
    is_deleted: partial.is_deleted ?? 0,
    kind: partial.kind || "cash",
    updated_at: 1,
  };
}

describe("system group month stats exclusion", () => {
  it("marks 系統 group categories as excluded", () => {
    const state = baseState();
    const excluded = monthStatsExcludedCategoryIds(state);
    expect(excluded.has("cat_init")).toBe(true);
    expect(excluded.has("cat_salary")).toBe(false);
  });

  it("getMonthProjection skips 初始化 but keeps salary", () => {
    const state = baseState({
      transactions: [
        tx({ category_id: "cat_init", amount: 500_000 }),
        tx({ category_id: "cat_salary", amount: 40_000 }),
      ],
    });
    const proj = getMonthProjection(state, "2026.08");
    expect(proj.cat_init).toBeUndefined();
    expect(proj.cat_salary).toBe(40_000);
  });

  it("excludes 初始化 by name even without matching group", () => {
    const state = baseState({
      groups: [],
      categories: [
        {
          id: "cat_init",
          name: "初始化",
          group_id: "missing",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [tx({ category_id: "cat_init", amount: 500_000 })],
    });
    expect(monthStatsExcludedCategoryIds(state).has("cat_init")).toBe(true);
    expect(getMonthProjection(state, "2026.08").cat_init).toBeUndefined();
  });
});
