import { describe, expect, it } from "vitest";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonth,
  formatNumber,
} from "./format";

describe("i18n formatting helpers", () => {
  it("formats numbers according to locale", () => {
    expect(formatNumber(1234567.5, undefined, "en")).toBe("1,234,567.5");
    expect(formatNumber(1234567.5, undefined, "zh-TW")).toBe("1,234,567.5");
    expect(formatNumber(1234567.5, undefined, "ja")).toBe("1,234,567.5");
    expect(formatNumber(1234567.5, undefined, "ko")).toBe("1,234,567.5");
  });

  it("formats currency values", () => {
    const enUsd = formatCurrency(1250, "USD", undefined, "en");
    const zhTwd = formatCurrency(
      1250,
      "TWD",
      { maximumFractionDigits: 0 },
      "zh-TW",
    );
    const jaJpy = formatCurrency(1250, "JPY", undefined, "ja");
    const koKrw = formatCurrency(1250, "KRW", undefined, "ko");
    expect(enUsd).toContain("1,250");
    expect(enUsd).toContain("$");
    expect(zhTwd).toContain("1,250");
    expect(jaJpy).toContain("1,250");
    expect(koKrw).toContain("1,250");
  });

  it("formats valid dates and returns empty string for invalid dates", () => {
    const ts = Date.UTC(2026, 11, 29, 8, 30);
    expect(formatDate(ts, { year: "numeric", timeZone: "UTC" }, "en")).toBe(
      "2026",
    );
    expect(
      formatDate(ts, { year: "numeric", timeZone: "UTC" }, "ja"),
    ).toContain("2026");
    expect(
      formatDate(ts, { year: "numeric", timeZone: "UTC" }, "ko"),
    ).toContain("2026");
    expect(formatDate("not-a-date", undefined, "en")).toBe("");
    expect(
      formatDateTime(
        ts,
        { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false },
        "en",
      ),
    ).toBe("08:30");
    expect(formatDateTime("invalid", undefined, "zh-TW")).toBe("");
  });

  it("formats YYYY-MM month strings and leaves invalid inputs untouched", () => {
    expect(formatMonth("2026-12", "en")).toContain("2026");
    expect(formatMonth("2026-12", "en")).toContain("Dec");
    expect(formatMonth("2026-12", "zh-TW")).toContain("2026");
    expect(formatMonth("2026-12", "zh-TW")).toContain("12");
    expect(formatMonth("2026-12", "ja")).toContain("2026");
    expect(formatMonth("2026-12", "ja")).toContain("12");
    expect(formatMonth("2026-12", "ko")).toContain("2026");
    expect(formatMonth("2026-12", "ko")).toContain("12");
    expect(formatMonth("bad-month", "en")).toBe("bad-month");
  });
});
