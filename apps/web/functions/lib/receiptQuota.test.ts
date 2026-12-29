import { describe, expect, it } from "vitest";
import {
  formatBytesShort,
  isReceiptsEnabled,
  RECEIPT_MONTHLY_QUOTA_BYTES,
  utcYearMonth,
} from "./receiptQuota";

describe("receiptQuota", () => {
  it("isReceiptsEnabled defaults on; falsey strings off", () => {
    expect(isReceiptsEnabled(undefined)).toBe(true);
    expect(isReceiptsEnabled("")).toBe(true);
    expect(isReceiptsEnabled("true")).toBe(true);
    expect(isReceiptsEnabled("false")).toBe(false);
    expect(isReceiptsEnabled("0")).toBe(false);
    expect(isReceiptsEnabled("off")).toBe(false);
    expect(isReceiptsEnabled(false)).toBe(false);
  });

  it("utcYearMonth formats UTC YYYY-MM", () => {
    expect(utcYearMonth(Date.UTC(2026, 6, 26, 12, 0, 0))).toBe("2026-07");
    expect(utcYearMonth(Date.UTC(2026, 0, 1, 0, 0, 0))).toBe("2026-01");
  });

  it("exports 200 MiB monthly cap", () => {
    expect(RECEIPT_MONTHLY_QUOTA_BYTES).toBe(200 * 1024 * 1024);
  });

  it("formatBytesShort", () => {
    expect(formatBytesShort(512)).toBe("512 B");
    expect(formatBytesShort(2048)).toBe("2.0 KB");
    expect(formatBytesShort(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});
