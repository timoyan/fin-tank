/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearOfficialFundCacheForTests,
  fetchOfficialFundNavSingleFlight,
  isValidSitcaFundCode,
  isValidTdccFundCode,
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
  parseCsvRows,
  parseSitcaNavCsv,
  parseTdccNavJson,
  searchOfficialFundCatalog,
} from "#fn/officialFundNav";

const SAMPLE_SITCA_CSV = `\uFEFF日期,基金統編,基金代號,基金名稱,基金淨值,幣別,受益憑證代號
20261222,12345678,DIOB2,"元大台灣卓越50基金,A類型",152.34,新臺幣,TW000T0010Y1
20261222,87654321,USDF1,瀚亞美國科技基金-美元,25.67,USD,
20261222,99999999,EURF1,歐元平衡基金,12.34,EUR,
`;

const SAMPLE_TDCC_JSON = [
  {
    "\ufeff基金代碼": "AL001",
    ISINCODE: "LU0096353940",
    基金名稱: "安聯收益成長基金-AM穩定月收類股(美元)",
    日期: "20261220",
    "基金淨值(金額)": "8.10",
    計價幣別: "美元",
  },
  {
    "\ufeff基金代碼": "AL001",
    ISINCODE: "LU0096353940",
    基金名稱: "安聯收益成長基金-AM穩定月收類股(美元)",
    日期: "20261222",
    "基金淨值(金額)": "8.25",
    計價幣別: "美元",
  },
  {
    "\ufeff基金代碼": "JP002",
    ISINCODE: "LU1234567890",
    基金名稱: "摩根多元入息基金(台幣)",
    日期: "20261222",
    "基金淨值(金額)": "10.45",
    計價幣別: "新台幣",
  },
  {
    "\ufeff基金代碼": "EU003",
    ISINCODE: "LU9999999999",
    基金名稱: "歐元收益基金",
    日期: "20261222",
    "基金淨值(金額)": "9.00",
    計價幣別: "EUR",
  },
];

describe("officialFundNav helpers", () => {
  beforeEach(() => {
    clearOfficialFundCacheForTests();
  });

  afterEach(() => {
    clearOfficialFundCacheForTests();
    vi.unstubAllGlobals();
  });

  it("normalizes and validates SITCA / TDCC codes", () => {
    expect(normalizeSitcaFundCode("  diob2 ")).toBe("DIOB2");
    expect(isValidSitcaFundCode("DIOB2")).toBe(true);
    expect(isValidSitcaFundCode("ab")).toBe(false);
    expect(isValidSitcaFundCode("DI-02")).toBe(false);

    expect(normalizeTdccFundCode(" lu0096353940 ")).toBe("LU0096353940");
    expect(isValidTdccFundCode("LU0096353940")).toBe(true);
    expect(isValidTdccFundCode("x")).toBe(false);
  });

  it("parses quoted CSV fields and handles escaped quotes", () => {
    const rows = parseCsvRows('\uFEFFa,"b,c","d""e"\r\n1,2,3\r\n');
    expect(rows).toEqual([
      ["a", "b,c", 'd"e'],
      ["1", "2", "3"],
    ]);
  });

  it("parses SITCA CSV, strips BOM, uses 基金統編 as canonical code with 受益憑證代號 as altCode", () => {
    const entries = parseSitcaNavCsv(SAMPLE_SITCA_CSV);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      code: "12345678",
      altCodes: ["TW000T0010Y1"],
      name: "元大台灣卓越50基金,A類型",
      price: 152.34,
      currency: "TWD",
      asOfDate: "2026-12-22",
    });
    expect(entries[1]).toEqual({
      code: "87654321",
      altCodes: [],
      name: "瀚亞美國科技基金-美元",
      price: 25.67,
      currency: "USD",
      asOfDate: "2026-12-22",
    });
  });

  it("prevents cross-company collision when different funds share the same 基金代號", async () => {
    const collidingCsv = `\uFEFF日期,基金統編,基金代號,基金名稱,基金淨值,幣別,受益憑證代號
20261222,01031298A,DDO03,匯豐龍鳳基金-A類型,220.09,新臺幣,TW000T0101Y1
20261222,92003102,DDO03,瀚亞高科技基金,481.41,新臺幣,TW000T0704Y4
`;
    const fetchSpy = vi.fn(
      async () => new Response(collidingCsv, { status: 200 }),
    ) as unknown as typeof fetch;
    const now = Date.UTC(2026, 11, 22, 10, 0, 0);

    const searchResults = await searchOfficialFundCatalog(
      "sitca_fund",
      "瀚亞高科技",
      "TWD",
      20,
      fetchSpy,
      now,
    );
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0].code).toBe("92003102");
    expect(searchResults[0].price).toBe(481.41);

    const eastspring = await fetchOfficialFundNavSingleFlight(
      "sitca_fund",
      "92003102",
      fetchSpy,
      now,
    );
    expect(eastspring.name).toBe("瀚亞高科技基金");
    expect(eastspring.price).toBe(481.41);

    const hsbc = await fetchOfficialFundNavSingleFlight(
      "sitca_fund",
      "01031298A",
      fetchSpy,
      now,
    );
    expect(hsbc.name).toBe("匯豐龍鳳基金-A類型");
    expect(hsbc.price).toBe(220.09);

    await expect(
      fetchOfficialFundNavSingleFlight("sitca_fund", "DDO03", fetchSpy, now),
    ).rejects.toThrow(/查無基金統編／代碼/);
  });

  it("parses TDCC JSON, strips BOM from keys, dedupes by latest date, and skips unsupported currencies", () => {
    const entries = parseTdccNavJson(SAMPLE_TDCC_JSON);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      code: "LU0096353940",
      altCodes: ["AL001"],
      name: "安聯收益成長基金-AM穩定月收類股(美元)",
      price: 8.25,
      currency: "USD",
      asOfDate: "2026-12-22",
    });
    expect(entries[1]).toEqual({
      code: "LU1234567890",
      altCodes: ["JP002"],
      name: "摩根多元入息基金(台幣)",
      price: 10.45,
      currency: "TWD",
      asOfDate: "2026-12-22",
    });
  });

  it("coalesces concurrent catalog fetches (single-flight) and reuses memory cache", async () => {
    const fetchSpy = vi.fn(
      async () => new Response(SAMPLE_SITCA_CSV, { status: 200 }),
    ) as unknown as typeof fetch;

    const now = Date.UTC(2026, 11, 22, 10, 0, 0);
    const [r1, r2] = await Promise.all([
      fetchOfficialFundNavSingleFlight("sitca_fund", "12345678", fetchSpy, now),
      fetchOfficialFundNavSingleFlight(
        "sitca_fund",
        "TW000T0010Y1",
        fetchSpy,
        now,
      ),
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(r1.price).toBe(152.34);
    expect(r2.code).toBe("12345678");

    // Subsequent lookup hits isolate memory cache
    const r3 = await fetchOfficialFundNavSingleFlight(
      "sitca_fund",
      "87654321",
      fetchSpy,
      now,
    );
    expect(r3.currency).toBe("USD");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("searches catalog by name, code, or altCode with optional currency filter", async () => {
    const fetchSpy = vi.fn(
      async () =>
        new Response(JSON.stringify(SAMPLE_TDCC_JSON), { status: 200 }),
    ) as unknown as typeof fetch;
    const now = Date.UTC(2026, 11, 22, 10, 0, 0);

    const byName = await searchOfficialFundCatalog(
      "tdcc_fund",
      "安聯",
      "USD",
      20,
      fetchSpy,
      now,
    );
    expect(byName).toHaveLength(1);
    expect(byName[0].code).toBe("LU0096353940");

    const byAlt = await searchOfficialFundCatalog(
      "tdcc_fund",
      "jp002",
      undefined,
      20,
      fetchSpy,
      now,
    );
    expect(byAlt).toHaveLength(1);
    expect(byAlt[0].currency).toBe("TWD");

    const mismatch = await searchOfficialFundCatalog(
      "tdcc_fund",
      "安聯",
      "TWD",
      20,
      fetchSpy,
      now,
    );
    expect(mismatch).toHaveLength(0);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("throws clear errors for invalid code or missing fund", async () => {
    const fetchSpy = vi.fn(
      async () => new Response(SAMPLE_SITCA_CSV, { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      fetchOfficialFundNavSingleFlight("sitca_fund", "x", fetchSpy),
    ).rejects.toThrow(/格式錯誤/);
    await expect(
      fetchOfficialFundNavSingleFlight("sitca_fund", "NOPE99", fetchSpy),
    ).rejects.toThrow(/查無基金統編／代碼/);
  });
});
