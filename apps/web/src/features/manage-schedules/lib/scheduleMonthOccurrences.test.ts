import { describe, expect, it } from "vitest";
import { groupScheduleOccurrencesByDate } from "@/features/manage-schedules/lib/scheduleMonthOccurrences";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import type { ScheduleRule } from "@/shared/model/finance/types";

const rule = (
  patch: Partial<ScheduleRule> & Pick<ScheduleRule, "id" | "name">,
): ScheduleRule =>
  normalizeSchedule({
    kind: "cash",
    amount: -500,
    currency: "TWD",
    frequency: "monthly",
    interval: 1,
    dayOfMonth: 10,
    startDate: "2026-01-01",
    source_funding_id: "t1",
    category_id: "c1",
    rule_model: "v2",
    is_paused: 0,
    is_deleted: 0,
    updated_at: 1,
    ...patch,
  });

describe("groupScheduleOccurrencesByDate", () => {
  it("buckets monthly occurrence in the month", () => {
    const map = groupScheduleOccurrencesByDate(
      [rule({ id: "r1", name: "房租" })],
      "2026-08",
    );
    expect(map.get("2026-08-10")?.map((i) => i.ruleId)).toEqual(["r1"]);
    expect(map.get("2026-08-10")?.[0]?.amount).toBe(-500);
  });

  it("excludes paused, deleted, and legacy rules", () => {
    const map = groupScheduleOccurrencesByDate(
      [
        rule({ id: "ok", name: "A" }),
        rule({ id: "paused", name: "B", is_paused: 1 }),
        rule({ id: "del", name: "C", is_deleted: 1 }),
        rule({ id: "leg", name: "D", rule_model: "legacy" }),
      ],
      "2026-08",
    );
    expect(map.get("2026-08-10")?.map((i) => i.ruleId)).toEqual(["ok"]);
  });
});
