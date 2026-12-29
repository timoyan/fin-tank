import { describe, expect, it } from "vitest";
import {
  isValidSitcaFundCode,
  isValidTdccFundCode,
  isValidTwStockCode,
  isValidUsStockCode,
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
  normalizeTwStockCode,
  normalizeUsStockCode,
} from "@/shared/model/finance/fundNavSource";

describe("SITCA & TDCC fund code helpers", () => {
  it("trims and uppercases SITCA and TDCC codes", () => {
    expect(normalizeSitcaFundCode("  diob2  ")).toBe("DIOB2");
    expect(normalizeTdccFundCode("  lu0096353940  ")).toBe("LU0096353940");
  });

  it("accepts valid SITCA and TDCC codes", () => {
    expect(isValidSitcaFundCode("DIOB2")).toBe(true);
    expect(isValidSitcaFundCode("12345678")).toBe(true);
    expect(isValidTdccFundCode("LU0096353940")).toBe(true);
    expect(isValidTdccFundCode("AL001")).toBe(true);
  });

  it("rejects empty / too short / symbols", () => {
    expect(isValidSitcaFundCode("")).toBe(false);
    expect(isValidSitcaFundCode("AB")).toBe(false);
    expect(isValidSitcaFundCode("ES-069")).toBe(false);
    expect(isValidTdccFundCode("")).toBe(false);
    expect(isValidTdccFundCode("LU-0096")).toBe(false);
  });
});

describe("normalizeTwStockCode & isValidTwStockCode", () => {
  it("strips .TW and .TWO suffixes, trims, and uppercases", () => {
    expect(normalizeTwStockCode(" 0050.tw ")).toBe("0050");
    expect(normalizeTwStockCode("00679b.TWO")).toBe("00679B");
    expect(normalizeTwStockCode("2330")).toBe("2330");
  });

  it("validates Taiwan stock and ETF codes", () => {
    expect(isValidTwStockCode("2330")).toBe(true);
    expect(isValidTwStockCode("0050.TW")).toBe(true);
    expect(isValidTwStockCode("00679B.TWO")).toBe(true);
    expect(isValidTwStockCode("2881A")).toBe(true);

    expect(isValidTwStockCode("AAPL")).toBe(false);
    expect(isValidTwStockCode("12")).toBe(false);
    expect(isValidTwStockCode("")).toBe(false);
  });
});

describe("normalizeUsStockCode & isValidUsStockCode", () => {
  it("strips .US suffix, converts hyphen to dot, trims, and uppercases", () => {
    expect(normalizeUsStockCode(" aapl.us ")).toBe("AAPL");
    expect(normalizeUsStockCode("brk-b")).toBe("BRK.B");
    expect(normalizeUsStockCode("VOO")).toBe("VOO");
  });

  it("validates US stock and ETF codes", () => {
    expect(isValidUsStockCode("AAPL")).toBe(true);
    expect(isValidUsStockCode("VOO")).toBe(true);
    expect(isValidUsStockCode("BRK.B")).toBe(true);
    expect(isValidUsStockCode("BRK-B")).toBe(true);
    expect(isValidUsStockCode("AAPL.US")).toBe(true);

    expect(isValidUsStockCode("0050")).toBe(false);
    expect(isValidUsStockCode("")).toBe(false);
    expect(isValidUsStockCode("TOOLONGTICKER")).toBe(false);
  });
});
