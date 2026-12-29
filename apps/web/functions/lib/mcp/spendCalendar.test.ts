import { describe, expect, it } from "vitest";
import { isExcludedFromMonthStats } from "./projections";
import {
  parseCalendarMonth,
  SPEND_CALENDAR_HARD_CAP,
  SpendCalendarOverflowError,
} from "./spendCalendar";

describe("parseCalendarMonth", () => {
  it("accepts YYYY-MM in range", () => {
    expect(parseCalendarMonth("2026-09")).toEqual({
      month: "2026-09",
      start: "2026-09-01",
      endExclusive: "2026-10-01",
    });
  });

  it("rolls December to next year", () => {
    expect(parseCalendarMonth("2026-12")?.endExclusive).toBe("2027-01-01");
  });

  it("rejects bad shapes", () => {
    expect(parseCalendarMonth(null)).toBeNull();
    expect(parseCalendarMonth("2026-9")).toBeNull();
    expect(parseCalendarMonth("2026-13")).toBeNull();
    expect(parseCalendarMonth("1899-01")).toBeNull();
  });
});

describe("spend calendar filter semantics", () => {
  it("keeps transfers conceptually (no dest filter) and drops 系統／初始化", () => {
    expect(isExcludedFromMonthStats("初始化", "日常")).toBe(true);
    expect(isExcludedFromMonthStats("薪水", "系統")).toBe(true);
    expect(isExcludedFromMonthStats("轉帳", "日常")).toBe(false);
  });

  it("exports hard cap constant", () => {
    expect(SPEND_CALENDAR_HARD_CAP).toBe(2000);
    expect(new SpendCalendarOverflowError("2026-01").name).toBe(
      "SpendCalendarOverflowError",
    );
  });
});
