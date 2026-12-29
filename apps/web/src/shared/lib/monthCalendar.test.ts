import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  clampMonthToYear,
  defaultCalendarMonth,
  monthDateRange,
  shiftCalendarMonth,
} from "@/shared/lib/monthCalendar";

describe("buildMonthGrid", () => {
  it("starts weeks on Monday for 2026-08", () => {
    const cells = buildMonthGrid("2026-08");
    expect(cells.length % 7).toBe(0);
    expect(cells.slice(0, 5).every((c) => !c.inMonth)).toBe(true);
    expect(cells[5]).toMatchObject({
      date: "2026-08-01",
      inMonth: true,
      day: 1,
    });
  });
});

describe("clampMonthToYear / defaultCalendarMonth / shiftCalendarMonth", () => {
  it("clamps to same month number in target year", () => {
    expect(clampMonthToYear("2025-03", 2026)).toBe("2026-03");
    expect(clampMonthToYear("2026-08", 2026)).toBe("2026-08");
  });

  it("defaults to current month when reportYear is this year", () => {
    expect(defaultCalendarMonth(2026, new Date(2026, 7, 25))).toBe("2026-08");
    expect(defaultCalendarMonth(2025, new Date(2026, 7, 25))).toBe("2025-12");
  });

  it("shifts months across year boundary", () => {
    expect(shiftCalendarMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftCalendarMonth("2026-12", 1)).toBe("2027-01");
  });
});

describe("monthDateRange", () => {
  it("returns first and last day", () => {
    expect(monthDateRange("2026-08")).toEqual({
      from: "2026-08-01",
      to: "2026-08-31",
    });
  });
});
