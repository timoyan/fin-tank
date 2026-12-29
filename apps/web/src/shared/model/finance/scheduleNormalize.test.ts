import { describe, expect, it } from "vitest";
import {
  normalizeSchedule,
  normalizeSchedules,
} from "@/shared/model/finance/scheduleNormalize";

describe("normalizeSchedule", () => {
  it("maps snake_case fields and action_type to kind", () => {
    const s = normalizeSchedule({
      id: "s1",
      name: "轉帳",
      action_type: "transfer",
      amount: 1000,
      currency: "TWD",
      frequency: "weekly",
      day_of_week: 2,
      day_of_month: 10,
      month_of_year: 6,
      start_date: "2026-03-01",
      end_date: null,
      interval_weeks: 2,
      source_funding_id: "t1",
      dest_funding_id: "t2",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.kind).toBe("transfer");
    expect(s.frequency).toBe("weekly");
    expect(s.weekday).toBe(2);
    expect(s.dayOfMonth).toBe(10);
    expect(s.monthOfYear).toBe(6);
    expect(s.intervalWeeks).toBe(2);
    expect(s.startDate).toBe("2026-03-01");
    expect(s.endDate).toBeNull();
    expect(s.dest_funding_id).toBe("t2");
  });

  it("defaults invalid kind/frequency and non-USD currency", () => {
    const s = normalizeSchedule({
      id: "s2",
      name: "怪",
      kind: "nope",
      frequency: "biweekly",
      currency: "JPY",
      amount: 50,
      source_funding_id: "t1",
      startDate: "2026-01-15",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.kind).toBe("cash");
    expect(s.frequency).toBe("monthly");
    expect(s.currency).toBe("TWD");
  });

  it("fills intervalDays from legacy custom interval when other intervals are 0", () => {
    const s = normalizeSchedule({
      id: "s3",
      name: "每 N 天",
      kind: "cash",
      frequency: "custom",
      interval: 7,
      interval_years: 0,
      interval_months: 0,
      interval_weeks: 0,
      interval_days: 0,
      amount: 100,
      source_funding_id: "t1",
      start_date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.interval).toBe(7);
    expect(s.intervalDays).toBe(7);
  });

  it("treats missing rule_model as legacy with pending status", () => {
    const s = normalizeSchedule({
      id: "s4",
      name: "舊",
      amount: 1,
      source_funding_id: "t1",
      startDate: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.rule_model).toBe("legacy");
    expect(s.legacy_status).toBe("pending");
    expect(s.is_paused).toBe(0);
  });

  it("keeps v2 and clears legacy_status", () => {
    const s = normalizeSchedule({
      id: "s5",
      name: "新",
      amount: 1,
      source_funding_id: "t1",
      startDate: "2026-01-01",
      rule_model: "v2",
      is_paused: 1,
      legacy_status: "pending",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(s.rule_model).toBe("v2");
    expect(s.is_paused).toBe(1);
    expect(s.legacy_status).toBeNull();
  });
});

describe("normalizeSchedules", () => {
  it("returns empty array for non-array input", () => {
    expect(normalizeSchedules(null)).toEqual([]);
    expect(normalizeSchedules(undefined)).toEqual([]);
    expect(normalizeSchedules({ id: "x" })).toEqual([]);
  });

  it("normalizes each item in an array", () => {
    const list = normalizeSchedules([
      {
        id: "a",
        name: "A",
        action_type: "invest_buy",
        amount: 1,
        source_funding_id: "t1",
        start_date: "2026-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].kind).toBe("invest_buy");
  });
});
