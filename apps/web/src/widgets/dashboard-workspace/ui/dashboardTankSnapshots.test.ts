import { describe, expect, it } from "vitest";
import { DEFAULT_TANK_TYPES } from "@/shared/model/finance/tankTypes";
import type { Tank } from "@/shared/model/finance/types";
import {
  buildDashboardTankSnapshots,
  DEFAULT_VISIBLE_TANKS,
} from "./dashboardTankSnapshots";

function makeTank(over: Partial<Tank> & { id: string; name: string }): Tank {
  return {
    type: "cash",
    currency: "TWD",
    balance: 0,
    updated_at: 1,
    is_deleted: 0,
    ...over,
  };
}

describe("buildDashboardTankSnapshots", () => {
  it("returns all tanks without hidden count when <= 4 active tanks", () => {
    const tanks = [
      makeTank({ id: "t1", name: "現金", balance: 60000 }),
      makeTank({ id: "t2", name: "薪轉戶", balance: 40000 }),
      makeTank({ id: "t3", name: "備用金", balance: 0 }),
      makeTank({ id: "t-del", name: "已刪", balance: 99999, is_deleted: 1 }),
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
    });

    expect(model.all).toHaveLength(3);
    expect(model.visibleDefault).toHaveLength(3);
    expect(model.hiddenCount).toBe(0);
    expect(model.hiddenSubtotalTwd).toBe(0);
    expect(model.all[0]?.id).toBe("t1");
    expect(model.all[0]?.sharePercent).toBe(60);
    expect(model.all[1]?.sharePercent).toBe(40);
    expect(model.all[2]?.sharePercent).toBeNull();
    expect(model.all[2]?.barPercent).toBe(0);
  });

  it("excludes credit_card and custom liability tanks (non-zero and zero balance) and prioritizes > 4 asset tanks", () => {
    const customTypes = [
      ...DEFAULT_TANK_TYPES,
      {
        id: "custom_debt",
        name: "Custom Debt",
        classification: "liability" as const,
        can_payoff: 1,
        can_use_for_investment: 0,
        sort_order: 99,
        is_system: 0,
        updated_at: 1,
        is_deleted: 0 as const,
      },
    ];
    const tanks = [
      makeTank({ id: "a1", name: "A-Big", balance: 100000 }),
      makeTank({ id: "a2", name: "A-Mid", balance: 50000 }),
      makeTank({ id: "a3", name: "A-Small", balance: 20000 }),
      makeTank({ id: "z1", name: "Z-Empty", balance: 0 }),
      makeTank({ id: "a4", name: "A-Tiny", balance: 5000 }),
      makeTank({
        id: "cc1",
        name: "Credit Card",
        type: "credit_card",
        balance: -8000,
      }),
      makeTank({
        id: "cc2",
        name: "Zero Card",
        type: "credit_card",
        balance: 0,
      }),
      makeTank({
        id: "debt1",
        name: "Custom Liability",
        type: "custom_debt",
        balance: -15000,
      }),
    ];

    const model = buildDashboardTankSnapshots(tanks, customTypes, {
      TWD: 1,
    });

    expect(DEFAULT_VISIBLE_TANKS).toBe(4);
    expect(model.all.map((t) => t.id)).toEqual(["a1", "a2", "a3", "a4", "z1"]);
    expect(model.visibleDefault.map((t) => t.id)).toEqual([
      "a1",
      "a2",
      "a3",
      "a4",
    ]);
    expect(model.hiddenCount).toBe(1);
    expect(model.hiddenSubtotalTwd).toBe(0);
  });

  it("returns an empty strip model when only liability tanks exist", () => {
    const customTypes = [
      ...DEFAULT_TANK_TYPES,
      {
        id: "custom_debt",
        name: "Custom Debt",
        classification: "liability" as const,
        can_payoff: 1,
        can_use_for_investment: 0,
        sort_order: 99,
        is_system: 0,
        updated_at: 1,
        is_deleted: 0 as const,
      },
    ];
    const tanks = [
      makeTank({
        id: "cc1",
        name: "Credit Card",
        type: "credit_card",
        balance: -8000,
      }),
      makeTank({
        id: "debt1",
        name: "Custom Liability",
        type: "custom_debt",
        balance: -15000,
      }),
    ];

    const model = buildDashboardTankSnapshots(tanks, customTypes, {
      TWD: 1,
    });

    expect(model).toEqual({
      all: [],
      visibleDefault: [],
      hiddenCount: 0,
      hiddenSubtotalTwd: 0,
    });
  });

  it("handles all-zero balances safely without NaN and excludes zero-balance liability tanks", () => {
    const tanks = [
      makeTank({ id: "t1", name: "Alpha", balance: 0 }),
      makeTank({ id: "t2", name: "Beta", type: "credit_card", balance: 0 }),
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
    });

    expect(model.all.map((t) => t.id)).toEqual(["t1"]);
    for (const snap of model.all) {
      expect(Number.isNaN(snap.barPercent)).toBe(false);
      expect(snap.barPercent).toBe(0);
      expect(snap.sharePercent).toBeNull();
    }
  });

  it("clamps negative asset tank bar to 0 without distorting positive share totals", () => {
    const tanks = [
      makeTank({ id: "a1", name: "Main", balance: 1000 }),
      makeTank({ id: "a2", name: "Overdrawn", balance: -200 }),
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
    });

    const main = model.all.find((t) => t.id === "a1");
    const overdrawn = model.all.find((t) => t.id === "a2");
    expect(main?.barPercent).toBe(100);
    expect(main?.sharePercent).toBe(100);
    expect(overdrawn?.barPercent).toBe(0);
    expect(overdrawn?.sharePercent).toBeNull();
  });

  it("normalizes multi-currency tanks to TWD for ordering and hidden subtotal", () => {
    const tanks = [
      makeTank({ id: "twd1", name: "TWD1", balance: 5000 }),
      makeTank({ id: "twd2", name: "TWD2", balance: 4000 }),
      makeTank({ id: "twd3", name: "TWD3", balance: 3000 }),
      makeTank({ id: "twd4", name: "TWD4", balance: 2000 }),
      makeTank({
        id: "usd1",
        name: "USD Savings",
        currency: "USD",
        balance: 300,
      }),
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
      USD: 0.03,
    });

    expect(model.visibleDefault[0]?.id).toBe("usd1");
    expect(model.visibleDefault[0]?.twdBalance).toBe(10000);
    expect(model.hiddenCount).toBe(1);
    expect(model.hiddenSubtotalTwd).toBe(2000);
  });

  it("prefixes active bank names, ignores deleted banks, avoids duplicate prefixes, and sorts ties by displayName", () => {
    const banks = [
      { id: "b1", name: "國泰", is_deleted: 0 },
      { id: "b2", name: "玉山", is_deleted: 0 },
      { id: "b-del", name: "已刪銀行", is_deleted: 1 },
      { id: "b-empty", name: "   ", is_deleted: 0 },
    ];
    const tanks = [
      makeTank({
        id: "t-cathay",
        name: "台幣活存",
        bank_id: "b1",
        balance: 0,
      }),
      makeTank({
        id: "t-esun",
        name: "台幣活存",
        bank_id: "b2",
        balance: 0,
      }),
      makeTank({
        id: "t-prefixed",
        name: "國泰 薪轉戶",
        bank_id: "b1",
        balance: 0,
      }),
      makeTank({
        id: "t-no-bank",
        name: "零錢包",
        bank_id: null,
        balance: 0,
      }),
      makeTank({
        id: "t-del-bank",
        name: "舊戶頭",
        bank_id: "b-del",
        balance: 0,
      }),
      makeTank({
        id: "t-empty-bank",
        name: "空白銀行戶頭",
        bank_id: "b-empty",
        balance: 0,
      }),
    ];

    const model = buildDashboardTankSnapshots(
      tanks,
      DEFAULT_TANK_TYPES,
      { TWD: 1 },
      DEFAULT_VISIBLE_TANKS,
      banks,
    );

    const byId = new Map(model.all.map((t) => [t.id, t]));
    expect(byId.get("t-cathay")?.bankName).toBe("國泰");
    expect(byId.get("t-cathay")?.displayName).toBe("國泰 · 台幣活存");
    expect(byId.get("t-esun")?.bankName).toBe("玉山");
    expect(byId.get("t-esun")?.displayName).toBe("玉山 · 台幣活存");
    expect(byId.get("t-prefixed")?.bankName).toBe("國泰");
    expect(byId.get("t-prefixed")?.displayName).toBe("國泰 薪轉戶");
    expect(byId.get("t-no-bank")?.bankName).toBeNull();
    expect(byId.get("t-no-bank")?.displayName).toBe("零錢包");
    expect(byId.get("t-del-bank")?.bankName).toBeNull();
    expect(byId.get("t-del-bank")?.displayName).toBe("舊戶頭");
    expect(byId.get("t-empty-bank")?.bankName).toBeNull();
    expect(byId.get("t-empty-bank")?.displayName).toBe("空白銀行戶頭");

    // Verify tie-breaker sort follows displayName ascending
    const expectedOrder = model.all
      .map((t) => t.displayName)
      .sort((a, b) => a.localeCompare(b));
    expect(model.all.map((t) => t.displayName)).toEqual(expectedOrder);
  });
});
