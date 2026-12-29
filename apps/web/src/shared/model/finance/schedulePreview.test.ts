import { describe, expect, it } from "vitest";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import { nextOccurrence } from "@/shared/model/finance/schedulePreview";

describe("nextOccurrence", () => {
  it("returns next monthly date on or after fromDate", () => {
    const rule = normalizeSchedule({
      id: "n1",
      name: "租金",
      kind: "cash",
      amount: -10000,
      frequency: "monthly",
      dayOfMonth: 1,
      startDate: "2025-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(nextOccurrence(rule, "2025-02-15")).toBe("2025-03-01");
    expect(nextOccurrence(rule, "2025-03-01")).toBe("2025-03-01");
  });

  it("returns null when ended or deleted", () => {
    const ended = normalizeSchedule({
      id: "n2",
      name: "結束",
      kind: "cash",
      amount: 1,
      frequency: "monthly",
      dayOfMonth: 5,
      startDate: "2024-01-01",
      endDate: "2024-12-31",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(nextOccurrence(ended, "2025-01-01")).toBeNull();

    const deleted = normalizeSchedule({
      ...ended,
      id: "n3",
      endDate: null,
      is_deleted: 1,
    });
    expect(nextOccurrence(deleted, "2025-01-01")).toBeNull();
  });
});
