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

  it("prioritizes non-zero liability tanks ahead of asset and zero-balance tanks when > 4", () => {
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
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
    });

    expect(DEFAULT_VISIBLE_TANKS).toBe(4);
    expect(model.visibleDefault.map((t) => t.id)).toEqual([
      "cc1",
      "a1",
      "a2",
      "a3",
    ]);
    expect(model.hiddenCount).toBe(2);
    expect(model.hiddenSubtotalTwd).toBe(5000);
    const cc = model.visibleDefault[0];
    expect(cc?.classification).toBe("liability");
    expect(cc?.sharePercent).toBeNull();
    expect(cc?.barPercent).toBeCloseTo(8, 2);
  });

  it("handles all-zero balances safely without NaN", () => {
    const tanks = [
      makeTank({ id: "t1", name: "Alpha", balance: 0 }),
      makeTank({ id: "t2", name: "Beta", type: "credit_card", balance: 0 }),
    ];

    const model = buildDashboardTankSnapshots(tanks, DEFAULT_TANK_TYPES, {
      TWD: 1,
    });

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
});
