import { describe, expect, it } from "vitest";
import {
  buildMonthsForYear,
  resolveDefaultReportYear,
} from "@/features/month-report";

describe("buildMonthsForYear", () => {
  it("returns twelve YYYY.MM keys for the year", () => {
    expect(buildMonthsForYear(2026)).toEqual([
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
    ]);
  });

  it("pads single-digit months with zero", () => {
    const months = buildMonthsForYear(1999);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("1999.01");
    expect(months[8]).toBe("1999.09");
    expect(months[9]).toBe("1999.10");
    expect(months[11]).toBe("1999.12");
  });
});

describe("resolveDefaultReportYear", () => {
  it("returns the current calendar year when there are no transactions", () => {
    expect(resolveDefaultReportYear([])).toBe(new Date().getFullYear());
  });

  it("returns the latest year among non-deleted transactions", () => {
    expect(
      resolveDefaultReportYear([
        { date: "2023-05-01" },
        { date: "2025-12-31" },
        { date: "2024-01-15" },
      ]),
    ).toBe(2025);
  });

  it("ignores soft-deleted transactions", () => {
    expect(
      resolveDefaultReportYear([
        { date: "2025-06-01", is_deleted: 1 },
        { date: "2022-03-10" },
      ]),
    ).toBe(2022);
  });

  it("falls back to current year when all transactions are deleted", () => {
    expect(
      resolveDefaultReportYear([
        { date: "2025-01-01", is_deleted: 1 },
        { date: "2024-08-08", is_deleted: 1 },
      ]),
    ).toBe(new Date().getFullYear());
  });

  it("skips dates that do not start with a finite year", () => {
    expect(
      resolveDefaultReportYear([
        { date: "not-a-date" },
        { date: "2021-11-02" },
      ]),
    ).toBe(2021);
  });
});
