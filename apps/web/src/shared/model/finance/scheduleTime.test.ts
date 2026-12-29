import { describe, expect, it } from "vitest";
import {
  coerceToLocalYmd,
  formatTimeZoneLabel,
  localDateToUtcIso,
  scheduleDatesToUtcPayload,
  utcInstantToLocalYmd,
} from "@/shared/model/finance/scheduleTime";

describe("scheduleTime", () => {
  it("round-trips local calendar date via UTC in Asia/Taipei", () => {
    const tz = "Asia/Taipei";
    const utc = localDateToUtcIso("2025-03-15", tz);
    expect(utc).toMatch(/Z$/);
    expect(utcInstantToLocalYmd(utc, tz)).toBe("2025-03-15");
  });

  it("coerces UTC ISO back to local ymd", () => {
    expect(coerceToLocalYmd("2025-03-14T16:00:00.000Z", "Asia/Taipei")).toBe(
      "2025-03-15",
    );
  });

  it("builds utc payload for sync", () => {
    const payload = scheduleDatesToUtcPayload({
      startDate: "2025-01-10",
      endDate: "2025-12-31",
      timezone: "Asia/Taipei",
    });
    expect(payload.timezone).toBe("Asia/Taipei");
    expect(payload.start_date).toMatch(/T/);
    expect(payload.end_date).toMatch(/T/);
    expect(utcInstantToLocalYmd(payload.start_date, "Asia/Taipei")).toBe(
      "2025-01-10",
    );
  });

  it("formats timezone label", () => {
    const label = formatTimeZoneLabel("Asia/Taipei");
    expect(label).toContain("Asia/Taipei");
  });
});
