import { describe, expect, it } from "vitest";
import type { FundNavResult } from "@/shared/api/fundNav";
import {
  allowedDataSourceProvidersForInstrument,
  defaultDataSourceProviderForInstrument,
  formatFundDataSourceProviderLabel,
  isAllowedDataSourceProviderForInstrument,
  isFundLinkable,
  isFundNavStale,
  isFundPriceProvider,
  isInstrumentPriceSyncable,
  isStockPriceProvider,
  isValidDataSourceCode,
  isValidFundDataSourceCode,
  normalizeDataSourceCode,
  validateFundNavResult,
} from "@/shared/model/finance/fundNavSync";

describe("isFundLinkable", () => {
  it("is linkable only for asset_class === fund", () => {
    expect(isFundLinkable({ asset_class: "fund" })).toBe(true);
    expect(isFundLinkable({ asset_class: "stock" })).toBe(false);
    expect(isFundLinkable({ asset_class: "etf" })).toBe(false);
  });
});

describe("isValidFundDataSourceCode", () => {
  it("accepts official fund codes", () => {
    expect(isValidFundDataSourceCode("DIOB2")).toBe(true);
    expect(isValidFundDataSourceCode("fsi003")).toBe(true);
  });

  it("rejects malformed codes", () => {
    expect(isValidFundDataSourceCode("")).toBe(false);
    expect(isValidFundDataSourceCode("ab")).toBe(false);
    expect(isValidFundDataSourceCode("ES-069")).toBe(false);
  });
});

describe("validateFundNavResult", () => {
  it("passes when currency matches", () => {
    const result: FundNavResult = {
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 153.83,
      currency: "TWD",
      asOfDate: "2026-08-06",
    };
    const validated = validateFundNavResult({ currency: "TWD" }, result);
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.price).toBe(153.83);
      expect(validated.asOfDate).toBe("2026-08-06");
    }
  });

  it("fails with a readable reason on currency mismatch", () => {
    const result: FundNavResult = {
      ok: true,
      provider: "tdcc_fund",
      code: "LU0096353940",
      price: 153.83,
      currency: "USD",
      asOfDate: "2026-08-06",
    };
    const validated = validateFundNavResult({ currency: "TWD" }, result);
    expect(validated.ok).toBe(false);
    if (!validated.ok) {
      expect(validated.reason).toMatch(/幣別不符/);
    }
  });

  it("passes through the upstream failure reason", () => {
    const result: FundNavResult = {
      ok: false,
      provider: "sitca_fund",
      code: "DIOB2",
      error: "同步失敗，來源網站目前無法連線或格式已變更",
    };
    const validated = validateFundNavResult({ currency: "TWD" }, result);
    expect(validated.ok).toBe(false);
    if (!validated.ok) {
      expect(validated.reason).toBe(
        "同步失敗，來源網站目前無法連線或格式已變更",
      );
    }
  });
});

describe("formatFundDataSourceProviderLabel", () => {
  it("maps a known provider to its Chinese label", () => {
    expect(formatFundDataSourceProviderLabel("sitca_fund")).toBe(
      "投信投顧公會（境內基金）",
    );
    expect(formatFundDataSourceProviderLabel("tdcc_fund")).toBe(
      "集保結算所（境外基金）",
    );
    expect(formatFundDataSourceProviderLabel("tw_stock")).toBe(
      "台灣證交所／櫃買",
    );
    expect(formatFundDataSourceProviderLabel("us_stock")).toBe(
      "Finnhub（美股）",
    );
  });

  it("returns an empty string for null/unknown/legacy values", () => {
    expect(formatFundDataSourceProviderLabel(null)).toBe("");
    expect(formatFundDataSourceProviderLabel(undefined)).toBe("");
    expect(formatFundDataSourceProviderLabel("fundrich")).toBe("");
  });
});

describe("isFundNavStale", () => {
  it("treats null (never synced) as stale", () => {
    expect(isFundNavStale(null, Date.now())).toBe(true);
  });

  it("is stale when the Asia/Taipei midnight of the date is >24h before now", () => {
    const taipeiMidnightUtcMs = Date.UTC(2026, 7, 6) - 8 * 60 * 60 * 1000;
    const now = taipeiMidnightUtcMs + 25 * 60 * 60 * 1000;
    expect(isFundNavStale("2026-08-06", now)).toBe(true);
  });

  it("is fresh when within the 24h window", () => {
    const taipeiMidnightUtcMs = Date.UTC(2026, 7, 6) - 8 * 60 * 60 * 1000;
    const now = taipeiMidnightUtcMs + 23 * 60 * 60 * 1000;
    expect(isFundNavStale("2026-08-06", now)).toBe(false);
  });

  it("is not yet stale exactly at the 24h boundary (strictly greater than)", () => {
    const taipeiMidnightUtcMs = Date.UTC(2026, 7, 6) - 8 * 60 * 60 * 1000;
    const now = taipeiMidnightUtcMs + 24 * 60 * 60 * 1000;
    expect(isFundNavStale("2026-08-06", now)).toBe(false);
  });
});

describe("allowedDataSourceProvidersForInstrument & defaults", () => {
  it("allows both sitca_fund and tdcc_fund for funds, with currency-based defaults", () => {
    expect(
      allowedDataSourceProvidersForInstrument({
        asset_class: "fund",
        currency: "TWD",
      }),
    ).toEqual(["sitca_fund", "tdcc_fund"]);
    expect(
      defaultDataSourceProviderForInstrument({
        asset_class: "fund",
        currency: "TWD",
      }),
    ).toBe("sitca_fund");
    expect(
      defaultDataSourceProviderForInstrument({
        asset_class: "fund",
        currency: "USD",
      }),
    ).toBe("tdcc_fund");
    expect(
      isAllowedDataSourceProviderForInstrument(
        { asset_class: "fund", currency: "TWD" },
        "tdcc_fund",
      ),
    ).toBe(true);
    expect(
      isAllowedDataSourceProviderForInstrument(
        { asset_class: "fund", currency: "TWD" },
        "fundrich",
      ),
    ).toBe(false);
    expect(isFundPriceProvider("sitca_fund")).toBe(true);
    expect(isFundPriceProvider("tdcc_fund")).toBe(true);
    expect(isFundPriceProvider("tw_stock")).toBe(false);
  });

  it("dispatches TWD stock/etf to tw_stock and USD stock/etf to us_stock", () => {
    expect(
      defaultDataSourceProviderForInstrument({
        asset_class: "stock",
        currency: "TWD",
      }),
    ).toBe("tw_stock");
    expect(
      defaultDataSourceProviderForInstrument({
        asset_class: "etf",
        currency: "USD",
      }),
    ).toBe("us_stock");
    expect(
      isInstrumentPriceSyncable({ asset_class: "etf", currency: "USD" }),
    ).toBe(true);
    expect(isStockPriceProvider("tw_stock")).toBe(true);
    expect(isStockPriceProvider("us_stock")).toBe(true);
    expect(isStockPriceProvider("sitca_fund")).toBe(false);
  });

  it("normalizes and validates codes per provider", () => {
    expect(normalizeDataSourceCode("tw_stock", " 0050.tw ")).toBe("0050");
    expect(isValidDataSourceCode("tw_stock", "0050.TW")).toBe(true);
    expect(normalizeDataSourceCode("us_stock", " brk-b.us ")).toBe("BRK.B");
    expect(isValidDataSourceCode("us_stock", "AAPL")).toBe(true);
    expect(normalizeDataSourceCode("sitca_fund", " diob2 ")).toBe("DIOB2");
    expect(isValidDataSourceCode("sitca_fund", "DIOB2")).toBe(true);
    expect(normalizeDataSourceCode("tdcc_fund", " lu0096353940 ")).toBe(
      "LU0096353940",
    );
    expect(isValidDataSourceCode("tdcc_fund", "LU0096353940")).toBe(true);
    expect(isValidDataSourceCode("fundrich", "ESI069")).toBe(false);
  });
});
