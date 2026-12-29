import { beforeEach, describe, expect, it } from "vitest";
import {
  enumerateOccurrences,
  occurrenceTxId,
  runDueSchedules,
} from "@/shared/model/finance/scheduleEngine";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import { store } from "@/shared/model/finance/storeCompat";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { ScheduleRule, SystemState } from "@/shared/model/finance/types";

const baseSchedule = (
  patch: Partial<ScheduleRule> & Pick<ScheduleRule, "id" | "name" | "kind">,
): ScheduleRule =>
  normalizeSchedule({
    amount: 1000,
    currency: "TWD",
    frequency: "monthly",
    interval: 1,
    dayOfMonth: 15,
    startDate: "2025-01-01",
    source_funding_id: "checking_cathay",
    category_id: "cat_phone",
    rule_model: "v2",
    is_paused: 0,
    is_deleted: 0,
    updated_at: 1,
    ...patch,
  });

describe("scheduleNormalize", () => {
  it("maps snake_case and defaults kind to cash", () => {
    const s = normalizeSchedule({
      id: "s1",
      name: "舊房貸",
      amount: -20000,
      category_id: "cat_x",
      source_funding_id: "t1",
      day_of_month: 5,
      start_date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.kind).toBe("cash");
    expect(s.frequency).toBe("monthly");
    expect(s.dayOfMonth).toBe(5);
    expect(s.startDate).toBe("2026-01-01");
  });
});

describe("enumerateOccurrences", () => {
  it("clamps monthly day 31 to end of short months", () => {
    const rule = baseSchedule({
      id: "m31",
      name: "月底",
      kind: "cash",
      dayOfMonth: 31,
      startDate: "2025-01-01",
    });
    const dates = enumerateOccurrences(rule, "2025-01-01", "2025-03-31");
    expect(dates).toEqual(["2025-01-31", "2025-02-28", "2025-03-31"]);
  });

  it("lists weekly occurrences", () => {
    const rule = baseSchedule({
      id: "w1",
      name: "週投",
      kind: "invest_buy",
      frequency: "weekly",
      weekday: 1,
      startDate: "2025-01-06", // Monday
      dayOfMonth: null,
    });
    const dates = enumerateOccurrences(rule, "2025-01-06", "2025-01-27");
    expect(dates).toEqual([
      "2025-01-06",
      "2025-01-13",
      "2025-01-20",
      "2025-01-27",
    ]);
  });

  it("lists custom year/month/day intervals", () => {
    const rule = baseSchedule({
      id: "c-ymd",
      name: "每1月15天",
      kind: "cash",
      frequency: "custom",
      intervalYears: 0,
      intervalMonths: 1,
      intervalDays: 15,
      startDate: "2025-01-01",
      dayOfMonth: null,
    });
    // 1/1 → 2/16 → 3/31 → 5/15…
    expect(enumerateOccurrences(rule, "2025-01-01", "2025-04-01")).toEqual([
      "2025-01-01",
      "2025-02-16",
      "2025-03-31",
    ]);
  });

  it("lists custom week intervals", () => {
    const rule = baseSchedule({
      id: "c-w",
      name: "每2週",
      kind: "cash",
      frequency: "custom",
      intervalYears: 0,
      intervalMonths: 0,
      intervalWeeks: 2,
      intervalDays: 0,
      startDate: "2025-01-01",
      dayOfMonth: null,
    });
    expect(enumerateOccurrences(rule, "2025-01-01", "2025-01-29")).toEqual([
      "2025-01-01",
      "2025-01-15",
      "2025-01-29",
    ]);
  });

  it("lists custom interval days (legacy interval field)", () => {
    const rule = baseSchedule({
      id: "c1",
      name: "每10天",
      kind: "cash",
      frequency: "custom",
      interval: 10,
      intervalYears: 0,
      intervalMonths: 0,
      intervalWeeks: 0,
      intervalDays: 0,
      startDate: "2025-01-01",
      dayOfMonth: null,
    });
    expect(enumerateOccurrences(rule, "2025-01-01", "2025-01-31")).toEqual([
      "2025-01-01",
      "2025-01-11",
      "2025-01-21",
      "2025-01-31",
    ]);
  });
});

describe("runDueSchedules", () => {
  beforeEach(() => {
    const state: SystemState = {
      banks: [],
      fundingLocations: [
        {
          id: "checking_cathay",
          name: "國泰世華 活存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 0,
          is_deleted: 0,
        },
        {
          id: "checking_other",
          name: "其他活存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      tankTypes: DEFAULT_TANK_TYPES.map((d) => ({ ...d })),
      groups: [
        {
          id: "group_expense",
          name: "支出",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      categories: [
        {
          id: "cat_phone",
          group_id: "group_expense",
          name: "手機",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      transactions: [],
      schedules: [],
      instruments: [
        {
          id: "inst_0050",
          symbol: "0050",
          name: "元大台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 100,
          last_price_at: 0,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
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
      rates: { rates: { TWD: 1 }, updated_at: 0 },
      bankBillPayments: [],
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
      last_sync_time: 0,
    };
    store.importState(state);
  });

  it("posts cash, transfer, invest_buy with deterministic ids and skips duplicates", () => {
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-cash",
        name: "手機費",
        kind: "cash",
        amount: -800,
        dayOfMonth: 10,
        startDate: "2025-01-01",
      }),
    });
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-xfer",
        name: "撥款",
        kind: "transfer",
        amount: 5000,
        category_id: "system-transfer",
        dest_funding_id: "checking_other",
        dayOfMonth: 10,
        startDate: "2025-01-01",
      }),
    });
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-buy",
        name: "定期0050",
        kind: "invest_buy",
        amount: 3000,
        category_id: "system-buy",
        instrument_id: "inst_0050",
        dayOfMonth: 10,
        startDate: "2025-01-01",
      }),
    });

    const first = store.runDueSchedules("2025-01-10");
    expect(first.posted).toBe(3);

    const txs = store.getState().transactions.filter((t) => t.is_deleted !== 1);
    expect(txs.map((t) => t.id).sort()).toEqual([
      occurrenceTxId("sched-buy", "2025-01-10"),
      occurrenceTxId("sched-cash", "2025-01-10"),
      occurrenceTxId("sched-xfer", "2025-01-10"),
    ]);

    const cash = txs.find(
      (t) => t.id === occurrenceTxId("sched-cash", "2025-01-10"),
    );
    expect(cash?.amount).toBe(-800);
    expect(cash?.kind).toBe("cash");
    expect(cash?.description).toBe("排程：手機費");

    const xfer = txs.find(
      (t) => t.id === occurrenceTxId("sched-xfer", "2025-01-10"),
    );
    expect(xfer?.dest_funding_id).toBe("checking_other");
    expect(xfer?.amount).toBe(5000);

    const buy = txs.find(
      (t) => t.id === occurrenceTxId("sched-buy", "2025-01-10"),
    );
    expect(buy?.kind).toBe("buy");
    expect(buy?.quantity).toBe(30);
    expect(buy?.amount).toBe(-3000);

    const pos = store
      .getState()
      .positions.find((p) => p.instrument_id === "inst_0050");
    expect(pos?.id).toBe("pos_inst_0050");
    expect(pos?.quantity).toBe(30);

    const second = store.runDueSchedules("2025-01-10");
    expect(second.posted).toBe(0);
    expect(second.skipped).toBeGreaterThanOrEqual(3);
    expect(
      store.getState().transactions.filter((t) => t.is_deleted !== 1),
    ).toHaveLength(3);

    const proj = store.getMonthProjection("2025.01");
    expect(proj["cat_phone"]).toBe(-800);
    expect(proj["system-buy"]).toBeUndefined();
    expect(proj["system-transfer"]).toBeUndefined();
  });

  it("catches up multiple months", () => {
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-rent",
        name: "房租",
        kind: "cash",
        amount: -10000,
        dayOfMonth: 1,
        startDate: "2025-01-01",
      }),
    });
    const result = store.runDueSchedules("2025-03-15");
    expect(result.posted).toBe(3);
    expect(
      store
        .getState()
        .transactions.map((t) => t.date)
        .sort(),
    ).toEqual(["2025-01-01", "2025-02-01", "2025-03-01"]);
  });

  it("skips legacy rules (no auto catch-up)", () => {
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-legacy",
        name: "舊規則",
        kind: "cash",
        amount: -500,
        dayOfMonth: 10,
        startDate: "2025-01-01",
        rule_model: "legacy",
      }),
    });
    const result = store.runDueSchedules("2025-01-10");
    expect(result.posted).toBe(0);
    expect(
      store.getState().transactions.filter((t) => t.is_deleted !== 1),
    ).toHaveLength(0);
  });

  it("skips paused v2 rules", () => {
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-paused",
        name: "暫停",
        kind: "cash",
        amount: -500,
        dayOfMonth: 10,
        startDate: "2025-01-01",
        rule_model: "v2",
        is_paused: 1,
      }),
    });
    const result = store.runDueSchedules("2025-01-10");
    expect(result.posted).toBe(0);
  });

  it("still posts active v2 and skips duplicate ids", () => {
    store.saveSchedule({
      ...baseSchedule({
        id: "sched-v2",
        name: "啟用",
        kind: "cash",
        amount: -200,
        dayOfMonth: 10,
        startDate: "2025-01-01",
        rule_model: "v2",
        is_paused: 0,
      }),
    });
    const first = store.runDueSchedules("2025-01-10");
    expect(first.posted).toBe(1);
    const second = store.runDueSchedules("2025-01-10");
    expect(second.posted).toBe(0);
    expect(second.skipped).toBeGreaterThanOrEqual(1);
  });
});

describe("runDueSchedules deps (direct)", () => {
  it("filters before calling saveTransaction", () => {
    const saved: string[] = [];
    const state: SystemState = {
      banks: [],
      fundingLocations: [],
      tankTypes: [],
      groups: [],
      categories: [
        {
          id: "cat_phone",
          group_id: "g",
          name: "手機",
          type: "expense",
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      transactions: [],
      schedules: [
        baseSchedule({
          id: "legacy-1",
          name: "舊",
          kind: "cash",
          rule_model: "legacy",
          dayOfMonth: 1,
          startDate: "2025-01-01",
        }),
        baseSchedule({
          id: "v2-1",
          name: "新",
          kind: "cash",
          rule_model: "v2",
          dayOfMonth: 1,
          startDate: "2025-01-01",
        }),
      ],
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
      rates: { rates: { TWD: 1 }, updated_at: 0 },
      bankBillPayments: [],
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
      last_sync_time: 0,
    };
    let live = state;
    const result = runDueSchedules(
      {
        getState: () => live,
        saveTransaction: (tx) => {
          saved.push(tx.id);
          live = {
            ...live,
            transactions: [...live.transactions, { ...tx, updated_at: 1 }],
          };
        },
        transferBetweenTanks: () => {},
        buyPosition: () => {},
      },
      "2025-01-01",
    );
    expect(result.posted).toBe(1);
    expect(saved).toEqual([occurrenceTxId("v2-1", "2025-01-01")]);
  });
});

describe("runDueSchedules stays synchronous and network-free (013-fund-nav-sync T022)", () => {
  it("returns a plain RunDueResult synchronously, not a Promise, with the same ScheduleEngineDeps shape", () => {
    const rule = baseSchedule({
      id: "sync-check",
      name: "同步性檢查",
      kind: "cash",
      startDate: "2025-01-01",
      category_id: "cat_phone",
    });
    const saved: string[] = [];
    const result = runDueSchedules(
      {
        getState: () =>
          ({
            schedules: [rule],
            transactions: [],
            categories: [],
          }) as unknown as SystemState,
        saveTransaction: (tx) => {
          saved.push(tx.id);
        },
        transferBetweenTanks: () => {},
        buyPosition: () => {},
      },
      "2025-01-01",
    );
    // Not a Promise/thenable — no network dependency was introduced.
    expect(result).not.toBeInstanceOf(Promise);
    expect(typeof (result as unknown as { then?: unknown }).then).not.toBe(
      "function",
    );
    expect(typeof result.posted).toBe("number");
    expect(typeof result.skipped).toBe("number");
    expect(Array.isArray(result.warnings)).toBe(true);
  });
});
