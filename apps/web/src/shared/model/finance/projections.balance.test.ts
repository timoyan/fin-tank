import { describe, expect, it } from "vitest";
import {
  getMonthProjection,
  getTanksWithBalances,
  getYearProjections,
  projectTanksWithBalancesFromLedger,
  toTWD,
} from "@/shared/model/finance/projections";
import type {
  FundingLocation,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

function fundingLoc(
  partial: Partial<FundingLocation> & Pick<FundingLocation, "id" | "currency">,
): FundingLocation {
  return {
    name: partial.name ?? partial.id,
    kind: "cash",
    bank_id: null,
    balance: 0,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
    ...partial,
  };
}

function tx(
  partial: Partial<Transaction> &
    Pick<Transaction, "id" | "amount" | "source_funding_id" | "currency">,
): Transaction {
  return {
    date: "2026-07-03",
    category_id: "c1",
    dest_funding_id: null,
    description: null,
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
    ...partial,
  };
}

describe("toTWD", () => {
  it("divides by foreign-per-TWD rate (USD≈0.03 → ~33 TWD per USD)", () => {
    expect(toTWD(10, "USD", { USD: 0.03 })).toBeCloseTo(333.333, 2);
  });

  it("prefers locked exchange_rate over global map", () => {
    expect(toTWD(10, "USD", { USD: 0.03 }, 0.05)).toBeCloseTo(200, 5);
  });
});

describe("projectTanksWithBalancesFromLedger", () => {
  it("keeps same-currency amounts without FX round-trip", () => {
    const state = {
      fundingLocations: [fundingLoc({ id: "cash_usd", currency: "USD" })],
      transactions: [
        tx({
          id: "u1",
          amount: 420,
          source_funding_id: "cash_usd",
          currency: "USD",
          // Wrong inverted rate (TWD per USD) must not distort native USD balance
          exchange_rate: 32,
        }),
      ],
      rates: { rates: { USD: 0.0307 }, updated_at: 1 },
    } as unknown as SystemState;

    const bal = projectTanksWithBalancesFromLedger(state).find(
      (t) => t.id === "cash_usd",
    );
    expect(bal?.balance).toBe(420);
  });

  it("deducts active bank bill payments from debit funding", () => {
    const state = {
      fundingLocations: [fundingLoc({ id: "f1", currency: "TWD" })],
      transactions: [
        tx({
          id: "init",
          amount: 1000,
          source_funding_id: "f1",
          currency: "TWD",
        }),
      ],
      bankBillPayments: [
        {
          id: "p1",
          user_id: "u1",
          bank_id: "b1",
          bill_year_month: "2026-08",
          amount: 200,
          currency: "TWD",
          debit_funding_id: "f1",
          paid_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "p2",
          user_id: "u1",
          bank_id: "b1",
          bill_year_month: "2026-07",
          amount: 50,
          currency: "TWD",
          debit_funding_id: "f1",
          paid_at: 1,
          updated_at: 1,
          is_deleted: 1,
        },
      ],
      rates: { rates: {}, updated_at: 1 },
    } as unknown as SystemState;

    const bal = projectTanksWithBalancesFromLedger(state).find(
      (t) => t.id === "f1",
    );
    expect(bal?.balance).toBe(800);
  });

  it("T018: multi-tank multi-currency fixture matches expected map in single pass", () => {
    const state = {
      fundingLocations: [
        fundingLoc({ id: "twd_cash", currency: "TWD", name: "現金" }),
        fundingLoc({ id: "twd_bank", currency: "TWD", name: "台幣銀行" }),
        fundingLoc({ id: "usd_bank", currency: "USD", name: "美金銀行" }),
        fundingLoc({ id: "deleted_tank", currency: "TWD", is_deleted: 1 }),
      ],
      transactions: [
        // twd_cash gets initial 1000
        tx({
          id: "tx_1",
          amount: 1000,
          source_funding_id: "twd_cash",
          currency: "TWD",
        }),
        // twd_cash expense -200
        tx({
          id: "tx_2",
          amount: -200,
          source_funding_id: "twd_cash",
          currency: "TWD",
        }),
        // transfer from twd_cash (300) to twd_bank (300)
        tx({
          id: "tx_3",
          amount: 300,
          source_funding_id: "twd_cash",
          dest_funding_id: "twd_bank",
          currency: "TWD",
        }),
        // usd_bank gets 100 USD (at locked rate 0.0307)
        tx({
          id: "tx_4",
          amount: 100,
          source_funding_id: "usd_bank",
          currency: "USD",
        }),
        // cross-currency transfer from twd_bank to usd_bank (600 TWD -> ~18.42 USD at rate 0.0307)
        tx({
          id: "tx_5",
          amount: 600,
          source_funding_id: "twd_bank",
          dest_funding_id: "usd_bank",
          currency: "TWD",
        }),
        // deleted transaction - should be ignored
        tx({
          id: "tx_del",
          amount: -99999,
          source_funding_id: "twd_cash",
          is_deleted: 1,
          currency: "TWD",
        }),
        // realized kind - should be ignored for tank balance
        tx({
          id: "tx_realized",
          amount: 5000,
          source_funding_id: "twd_bank",
          kind: "realized",
          currency: "TWD",
        }),
      ],
      bankBillPayments: [
        // payment 100 TWD from twd_bank
        {
          id: "bbp_1",
          user_id: "u1",
          bank_id: "b1",
          bill_year_month: "2026-08",
          amount: 100,
          currency: "TWD",
          debit_funding_id: "twd_bank",
          paid_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        // deleted payment - ignored
        {
          id: "bbp_del",
          user_id: "u1",
          bank_id: "b1",
          bill_year_month: "2026-08",
          amount: 500,
          currency: "TWD",
          debit_funding_id: "twd_bank",
          paid_at: 1,
          updated_at: 1,
          is_deleted: 1,
        },
      ],
      rates: { rates: { USD: 0.0307 }, updated_at: 1 },
    } as unknown as SystemState;

    const tanks = projectTanksWithBalancesFromLedger(state);
    expect(tanks.length).toBe(3); // deleted_tank is excluded

    const twdCash = tanks.find((t) => t.id === "twd_cash");
    const twdBank = tanks.find((t) => t.id === "twd_bank");
    const usdBank = tanks.find((t) => t.id === "usd_bank");

    // twd_cash: 0 + 1000 - 200 - 300 = 500
    expect(twdCash?.balance).toBe(500);

    // twd_bank: 0 + 300 (transfer from cash) - 600 (transfer to usd) - 100 (bill payment) = -400
    expect(twdBank?.balance).toBe(-400);

    // usd_bank: 0 + 100 USD + (600 TWD * 0.0307 = 18.42 USD) = 118.42 USD
    expect(usdBank?.balance).toBe(118.42);
  });
});

describe("getTanksWithBalances (materialized)", () => {
  it("reads fundingLocations.balance without scanning transactions", () => {
    const state = {
      fundingLocations: [
        fundingLoc({ id: "f1", currency: "TWD", balance: 777 }),
      ],
      transactions: [],
      rates: { rates: {}, updated_at: 1 },
    } as unknown as SystemState;
    expect(
      getTanksWithBalances(state).find((t) => t.id === "f1")?.balance,
    ).toBe(777);
  });
});

describe("getYearProjections (063)", () => {
  it("matches getMonthProjection for all 12 months in a single pass", () => {
    const months = [
      "2026.01",
      "2026.02",
      "2026.03",
      "2026.04",
      "2026.05",
      "2026.06",
      "2026.07",
      "2026.08",
      "2026.09",
      "2026.10",
      "2026.11",
      "2026.12",
    ];

    const state = {
      transactions: [
        tx({
          id: "t1",
          date: "2026-01-15",
          category_id: "cat_food",
          amount: -300,
          currency: "TWD",
          source_funding_id: "cash",
        }),
        tx({
          id: "t2",
          date: "2026-01-20",
          category_id: "cat_salary",
          amount: 50000,
          currency: "TWD",
          source_funding_id: "cash",
        }),
        tx({
          id: "t3",
          date: "2026-02-10",
          category_id: "cat_food",
          amount: -450,
          currency: "TWD",
          source_funding_id: "cash",
        }),
        tx({
          id: "t4",
          date: "2026-08-01",
          category_id: "cat_travel",
          amount: -5000,
          currency: "TWD",
          source_funding_id: "cash",
        }),
        tx({
          id: "t5",
          date: "2026-12-25",
          category_id: "cat_gift",
          amount: -1200,
          currency: "TWD",
          source_funding_id: "cash",
        }),
        // Deleted tx - ignored
        tx({
          id: "t_del",
          date: "2026-01-10",
          category_id: "cat_food",
          amount: -999,
          currency: "TWD",
          source_funding_id: "cash",
          is_deleted: 1,
        }),
        // Different year tx - ignored
        tx({
          id: "t_2025",
          date: "2025-08-01",
          category_id: "cat_travel",
          amount: -2000,
          currency: "TWD",
          source_funding_id: "cash",
        }),
      ],
      categories: [
        { id: "cat_food", name: "餐飲", group_id: "g_exp", is_deleted: 0 },
        { id: "cat_salary", name: "薪資", group_id: "g_inc", is_deleted: 0 },
        { id: "cat_travel", name: "旅遊", group_id: "g_exp", is_deleted: 0 },
        { id: "cat_gift", name: "禮物", group_id: "g_exp", is_deleted: 0 },
      ],
      groups: [
        { id: "g_exp", name: "支出", is_deleted: 0 },
        { id: "g_inc", name: "收入", is_deleted: 0 },
      ],
      rates: { rates: { USD: 0.0307 }, updated_at: 1 },
    } as unknown as SystemState;

    const yearProjections = getYearProjections(state, months);

    for (const m of months) {
      const monthProjection = getMonthProjection(state, m);
      expect(yearProjections[m]).toEqual(monthProjection);
    }

    expect(yearProjections["2026.01"]).toEqual({
      cat_food: -300,
      cat_salary: 50000,
    });
    expect(yearProjections["2026.02"]).toEqual({
      cat_food: -450,
    });
    expect(yearProjections["2026.08"]).toEqual({
      cat_travel: -5000,
    });
    expect(yearProjections["2026.03"]).toEqual({});
  });
});
