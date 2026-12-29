import { describe, expect, it } from "vitest";
import {
  currencyCode,
  currencySymbol,
  formatMoney,
} from "@/shared/lib/formatMoney";

describe("formatMoney", () => {
  it("formats TWD and USD with symbol then optional sign", () => {
    expect(formatMoney(0, "TWD")).toBe("NT$ 0");
    expect(formatMoney(1234.5, "TWD")).toBe("NT$ 1,235");
    expect(formatMoney(12.5, "USD")).toBe("US$ 12.5");
    expect(formatMoney(-959, "TWD")).toBe("NT$ -959");
    expect(formatMoney(-100, "TWD")).toBe("NT$ -100");
  });

  it("decimals:true keeps unit-price fractions for TWD (fund NAV)", () => {
    expect(formatMoney(628.49, "TWD", { decimals: true })).toBe("NT$ 628.49");
    expect(formatMoney(153.83, "TWD", { decimals: true })).toBe("NT$ 153.83");
    expect(formatMoney(600, "TWD", { decimals: true })).toBe("NT$ 600");
    expect(formatMoney(12.5, "USD", { decimals: true })).toBe("US$ 12.5");
  });

  it("supports signed positives", () => {
    expect(formatMoney(100, "TWD", { signed: true })).toBe("NT$ +100");
    expect(formatMoney(-50, "TWD", { signed: true })).toBe("NT$ -50");
    expect(formatMoney(0, "TWD", { signed: true })).toBe("NT$ 0");
  });

  it("non-finite amounts render as zero (not 非數值)", () => {
    expect(formatMoney(Number.NaN, "TWD")).toBe("NT$ 0");
    expect(formatMoney(Number.POSITIVE_INFINITY, "TWD")).toBe("NT$ 0");
  });

  it("exposes currency helpers", () => {
    expect(currencyCode("usd")).toBe("USD");
    expect(currencySymbol("JPY")).toBe("JP¥");
    expect(currencySymbol("CAD")).toBe("CA$");
    expect(formatMoney(25.5, "CAD")).toBe("CA$ 25.5");
  });
});
