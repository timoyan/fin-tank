/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearTwStockCacheForTests,
  fetchTwStockQuoteSingleFlight,
  isValidTwStockCode,
  normalizeTwStockCode,
  parseRocDate,
  parseTwClosingPrice,
  parseTwseOpenDataCsv,
  TPEX_CLOSE_QUOTES_URL,
  TWSE_DAY_ALL_URL,
  TWSE_OPEN_DATA_CSV_URL,
  twStockCacheBucket,
} from "./twStockQuote";

const CSV_HEADER =
  "日期,證券代號,證券名稱,成交股數,成交金額,開盤價,最高價,最低價,收盤價,漲跌價差,成交筆數";

function buildCsv(rows: string[]): string {
  return `\uFEFF${CSV_HEADER}\r\n${rows.join("\r\n")}\r\n`;
}

describe("normalizeTwStockCode & isValidTwStockCode", () => {
  it("normalizes .TW, .TWO, whitespace, and lowercase", () => {
    expect(normalizeTwStockCode(" 0050.tw ")).toBe("0050");
    expect(normalizeTwStockCode("00679b.TWO")).toBe("00679B");
    expect(normalizeTwStockCode("2330")).toBe("2330");
  });

  it("validates Taiwan stock and ETF codes", () => {
    expect(isValidTwStockCode("2330")).toBe(true);
    expect(isValidTwStockCode("0050.TW")).toBe(true);
    expect(isValidTwStockCode("00878")).toBe(true);
    expect(isValidTwStockCode("00679B.TWO")).toBe(true);
    expect(isValidTwStockCode("2881A")).toBe(true);

    expect(isValidTwStockCode("AAPL")).toBe(false);
    expect(isValidTwStockCode("12")).toBe(false);
    expect(isValidTwStockCode("1234567")).toBe(false);
    expect(isValidTwStockCode("")).toBe(false);
  });
});

describe("parseRocDate", () => {
  it("converts 6-7 digit ROC strings and slash/dash formats to ISO", () => {
    expect(parseRocDate("1151215")).toBe("2026-12-15");
    expect(parseRocDate("990102")).toBe("2010-01-02");
    expect(parseRocDate("115/12/15")).toBe("2026-12-15");
    expect(parseRocDate("115-12-5")).toBe("2026-12-05");
    expect(parseRocDate("2026-12-15")).toBe("2026-12-15");
  });

  it("rejects invalid calendar dates and empty strings", () => {
    expect(parseRocDate("1150230")).toBeNull();
    expect(parseRocDate("1130229")).toBe("2024-02-29");
    expect(parseRocDate("1150229")).toBeNull();
    expect(parseRocDate("1151301")).toBeNull();
    expect(parseRocDate("")).toBeNull();
    expect(parseRocDate(undefined)).toBeNull();
  });
});

describe("parseTwClosingPrice", () => {
  it("parses valid numeric strings with commas and rejects halted/invalid values", () => {
    expect(parseTwClosingPrice("85.00")).toBe(85);
    expect(parseTwClosingPrice(" 2,000.50 ")).toBe(2000.5);
    expect(parseTwClosingPrice(105.5)).toBe(105.5);

    expect(parseTwClosingPrice("--")).toBeNull();
    expect(parseTwClosingPrice("---")).toBeNull();
    expect(parseTwClosingPrice("0")).toBeNull();
    expect(parseTwClosingPrice("-5")).toBeNull();
    expect(parseTwClosingPrice("")).toBeNull();
  });
});

describe("twStockCacheBucket", () => {
  it("switches from #pre to #post at 15:00 Asia/Taipei and rolls over at 00:00 Taipei", () => {
    // 2026-12-16 14:59:00 Asia/Taipei === 2026-12-16T06:59:00Z
    expect(twStockCacheBucket(Date.parse("2026-12-16T06:59:00Z"))).toBe(
      "2026-12-16#pre",
    );
    // 2026-12-16 15:00:00 Asia/Taipei === 2026-12-16T07:00:00Z
    expect(twStockCacheBucket(Date.parse("2026-12-16T07:00:00Z"))).toBe(
      "2026-12-16#post",
    );
    // 2026-12-16 23:59:00 Asia/Taipei === 2026-12-16T15:59:00Z
    expect(twStockCacheBucket(Date.parse("2026-12-16T15:59:00Z"))).toBe(
      "2026-12-16#post",
    );
    // 2026-12-17 00:00:00 Asia/Taipei === 2026-12-16T16:00:00Z
    expect(twStockCacheBucket(Date.parse("2026-12-16T16:00:00Z"))).toBe(
      "2026-12-17#pre",
    );
  });
});

describe("parseTwseOpenDataCsv", () => {
  it("parses UTF-8 BOM, CRLF, quoted commas, and escaped quotes", () => {
    const csv = buildCsv([
      '"1151216","0050","元大台灣50","10,000","855,000","85.00","86.00","84.50","85.50","+0.50","1,200"',
      '"1151216","2330","台積電 ""TSMC"", Inc.","5,000","5,250,000","1,040.00","1,055.00","1,035.00","1,050.00","+10.00","3,000"',
      '"1151216","2412","中華電","100","10,000","","","","","","10"',
    ]);
    const map = parseTwseOpenDataCsv(csv);
    expect(map.size).toBe(3);
    expect(map.get("0050")).toEqual({
      code: "0050",
      name: "元大台灣50",
      rawDate: "1151216",
      rawClose: "85.50",
    });
    expect(map.get("2330")).toEqual({
      code: "2330",
      name: '台積電 "TSMC", Inc.',
      rawDate: "1151216",
      rawClose: "1,050.00",
    });
    expect(map.get("2412")?.rawClose).toBe("");
  });

  it("returns empty map for HTML maintenance page, missing 日期 header, or blank body", () => {
    expect(
      parseTwseOpenDataCsv("<html><body>Maintenance</body></html>").size,
    ).toBe(0);
    expect(
      parseTwseOpenDataCsv(
        '證券代號,證券名稱,收盤價\r\n"0050","元大台灣50","85.50"\r\n',
      ).size,
    ).toBe(0);
    expect(parseTwseOpenDataCsv("").size).toBe(0);
  });
});

describe("fetchTwStockQuoteSingleFlight", () => {
  beforeEach(() => {
    clearTwStockCacheForTests();
  });

  afterEach(() => {
    clearTwStockCacheForTests();
  });

  it("TWSE CSV primary hit does not call JSON fallback or TPEx", async () => {
    const csv = buildCsv([
      '"1151216","0050","元大台灣50","1","1","85","86","84","85.20","0","1"',
    ]);
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const quote = await fetchTwStockQuoteSingleFlight("0050.TW", fetchSpy);
    expect(quote).toEqual({
      code: "0050",
      name: "元大台灣50",
      price: 85.2,
      currency: "TWD",
      asOfDate: "2026-12-16",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      TWSE_OPEN_DATA_CSV_URL,
      expect.anything(),
    );
  });

  it("falls back to TWSE_DAY_ALL_URL when primary CSV fails, returns HTML, or is empty", async () => {
    for (const badCsvResponse of [
      () => Promise.reject(new Error("network down")),
      () => Promise.resolve(new Response("error", { status: 500 })),
      () =>
        Promise.resolve(
          new Response("<html>maintenance</html>", { status: 200 }),
        ),
      () => Promise.resolve(new Response("", { status: 200 })),
    ]) {
      clearTwStockCacheForTests();
      const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === TWSE_OPEN_DATA_CSV_URL) {
          return badCsvResponse();
        }
        if (url === TWSE_DAY_ALL_URL) {
          return new Response(
            JSON.stringify([
              {
                Code: "0050",
                Name: "元大台灣50",
                Date: "1151215",
                ClosingPrice: "84.90",
              },
            ]),
            { status: 200 },
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      }) as unknown as typeof fetch;

      const quote = await fetchTwStockQuoteSingleFlight("0050", fetchSpy);
      expect(quote.price).toBe(84.9);
      expect(quote.asOfDate).toBe("2026-12-15");
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    }
  });

  it("falls back to TPEx only when absent from TWSE", async () => {
    const csv = buildCsv([
      '"1151216","2330","台積電","1","1","1040","1055","1035","1050.00","0","1"',
    ]);
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      if (url === TPEX_CLOSE_QUOTES_URL) {
        return new Response(
          JSON.stringify([
            {
              SecuritiesCompanyCode: "00679B",
              CompanyName: "元大美債20年",
              Date: "1151216",
              Close: "29.45",
            },
          ]),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const quote = await fetchTwStockQuoteSingleFlight("00679B.TWO", fetchSpy);
    expect(quote).toEqual({
      code: "00679B",
      name: "元大美債20年",
      price: 29.45,
      currency: "TWD",
      asOfDate: "2026-12-16",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("rejects halted security and missing symbol with distinct messages", async () => {
    const csv = buildCsv([
      '"1151216","2330","台積電","0","0","--","--","--","--","0","0"',
    ]);
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      if (url === TPEX_CLOSE_QUOTES_URL) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    await expect(
      fetchTwStockQuoteSingleFlight("2330", fetchSpy),
    ).rejects.toThrow(/無有效收盤價/);

    await expect(
      fetchTwStockQuoteSingleFlight("9999", fetchSpy),
    ).rejects.toThrow(/查無此台股/);
  });

  it("deduplicates parallel uncached calls for different codes into one TWSE fetch", async () => {
    let resolveTwse!: (r: Response) => void;
    const gate = new Promise<Response>((resolve) => {
      resolveTwse = resolve;
    });
    const fetchSpy = vi.fn(async () => gate) as unknown as typeof fetch;

    const p1 = fetchTwStockQuoteSingleFlight("0050", fetchSpy);
    const p2 = fetchTwStockQuoteSingleFlight("2330", fetchSpy);

    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

    resolveTwse(
      new Response(
        buildCsv([
          '"1151216","0050","元大台灣50","1","1","85","85","85","85.00","0","1"',
          '"1151216","2330","台積電","1","1","1050","1050","1050","1050.00","0","1"',
        ]),
        { status: 200 },
      ),
    );

    const [q1, q2] = await Promise.all([p1, p2]);
    expect(q1.price).toBe(85);
    expect(q2.price).toBe(1050);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("clears inflight on upstream HTTP 500 fallback failure so subsequent retry succeeds", async () => {
    let attempt = 0;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response("csv down", { status: 500 });
      }
      if (url === TWSE_DAY_ALL_URL) {
        attempt++;
        if (attempt === 1) {
          return new Response("server error", { status: 500 });
        }
        return new Response(
          JSON.stringify([
            {
              Code: "0050",
              Name: "元大台灣50",
              Date: "1151215",
              ClosingPrice: "85.00",
            },
          ]),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    await expect(
      fetchTwStockQuoteSingleFlight("0050", fetchSpy),
    ).rejects.toThrow(/HTTP 500/);

    const quote = await fetchTwStockQuoteSingleFlight("0050", fetchSpy);
    expect(quote.price).toBe(85);
    expect(attempt).toBe(2);
  });

  it("does not cache empty [] upstream responses so subsequent call re-fetches", async () => {
    let twseJsonCalls = 0;
    let tpexCalls = 0;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response("", { status: 200 });
      }
      if (url === TWSE_DAY_ALL_URL) {
        twseJsonCalls++;
        if (twseJsonCalls === 1) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(
          JSON.stringify([
            {
              Code: "0050",
              Name: "元大台灣50",
              Date: "1151215",
              ClosingPrice: "85.00",
            },
          ]),
          { status: 200 },
        );
      }
      if (url === TPEX_CLOSE_QUOTES_URL) {
        tpexCalls++;
        return new Response(JSON.stringify([]), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    await expect(
      fetchTwStockQuoteSingleFlight("0050", fetchSpy),
    ).rejects.toThrow(/查無此台股/);
    expect(twseJsonCalls).toBe(1);
    expect(tpexCalls).toBe(1);

    const quote = await fetchTwStockQuoteSingleFlight("0050", fetchSpy);
    expect(quote.price).toBe(85);
    expect(twseJsonCalls).toBe(2);
  });

  it("invalidates isolate cache across the 14:59 -> 15:00 Asia/Taipei boundary", async () => {
    let calls = 0;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        calls++;
        const price = calls === 1 ? "85.00" : "86.00";
        return new Response(
          buildCsv([
            `"1151216","0050","元大台灣50","1","1","85","86","85","${price}","0","1"`,
          ]),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const preMs = Date.parse("2026-12-16T06:59:00Z"); // 14:59 Taipei
    const postMs = Date.parse("2026-12-16T07:00:00Z"); // 15:00 Taipei

    const q1 = await fetchTwStockQuoteSingleFlight("0050", fetchSpy, preMs);
    expect(q1.price).toBe(85);
    expect(calls).toBe(1);

    // Same bucket reuses isolate cache
    const q1Again = await fetchTwStockQuoteSingleFlight(
      "0050",
      fetchSpy,
      preMs + 30_000,
    );
    expect(q1Again.price).toBe(85);
    expect(calls).toBe(1);

    // Crossing 15:00 Taipei invalidates and re-fetches
    const q2 = await fetchTwStockQuoteSingleFlight("0050", fetchSpy, postMs);
    expect(q2.price).toBe(86);
    expect(calls).toBe(2);
  });
});
