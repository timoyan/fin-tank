/** @vitest-environment node */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearUsStockCacheForTests,
  FINNHUB_QUOTE_URL,
  fetchUsStockQuoteSingleFlight,
  formatUsTradeDate,
  isValidUsStockCode,
  normalizeUsStockCode,
  usStockCacheBucket,
} from "#fn/usStockQuote";

describe("usStockQuote normalization & validation", () => {
  it("normalizes case, whitespace, .US suffix, and hyphen to dot", () => {
    expect(normalizeUsStockCode(" aapl ")).toBe("AAPL");
    expect(normalizeUsStockCode("brk-b")).toBe("BRK.B");
    expect(normalizeUsStockCode("aapl.us")).toBe("AAPL");
    expect(normalizeUsStockCode("voo.US")).toBe("VOO");
  });

  it("validates US stock and ETF codes and rejects invalid/TW codes", () => {
    expect(isValidUsStockCode("AAPL")).toBe(true);
    expect(isValidUsStockCode("VOO")).toBe(true);
    expect(isValidUsStockCode("BRK.B")).toBe(true);
    expect(isValidUsStockCode("BRK-B")).toBe(true);
    expect(isValidUsStockCode("AAPL.US")).toBe(true);

    expect(isValidUsStockCode("0050")).toBe(false);
    expect(isValidUsStockCode("2330")).toBe(false);
    expect(isValidUsStockCode("")).toBe(false);
    expect(isValidUsStockCode("TOOLONGTICKER")).toBe(false);
    expect(isValidUsStockCode("BAD/TICK")).toBe(false);
  });
});

describe("usStockCacheBucket (America/New_York 16:00 DST-aware)", () => {
  it("splits EDT (summer, UTC-4) at 16:00 NY = 20:00 UTC", () => {
    // 2026-07-15 19:59 UTC = 15:59 EDT -> pre
    expect(usStockCacheBucket(Date.UTC(2026, 6, 15, 19, 59))).toBe(
      "2026-07-15#pre",
    );
    // 2026-07-15 20:00 UTC = 16:00 EDT -> post
    expect(usStockCacheBucket(Date.UTC(2026, 6, 15, 20, 0))).toBe(
      "2026-07-15#post",
    );
  });

  it("splits EST (winter, UTC-5) at 16:00 NY = 21:00 UTC", () => {
    // 2026-12-15 20:59 UTC = 15:59 EST -> pre
    expect(usStockCacheBucket(Date.UTC(2026, 11, 15, 20, 59))).toBe(
      "2026-12-15#pre",
    );
    // 2026-12-15 21:00 UTC = 16:00 EST -> post
    expect(usStockCacheBucket(Date.UTC(2026, 11, 15, 21, 0))).toBe(
      "2026-12-15#post",
    );
  });
});

describe("formatUsTradeDate", () => {
  it("formats unix seconds in America/New_York", () => {
    // 2026-12-16 01:00 UTC = 2026-12-15 20:00 EST
    const ts = Math.floor(Date.UTC(2026, 11, 16, 1, 0) / 1000);
    expect(formatUsTradeDate(ts)).toBe("2026-12-15");
    expect(formatUsTradeDate(0)).toBeNull();
    expect(formatUsTradeDate(-10)).toBeNull();
    expect(formatUsTradeDate(Number.NaN)).toBeNull();
    expect(formatUsTradeDate(1e20)).toBeNull();
  });
});

describe("fetchUsStockQuoteSingleFlight", () => {
  afterEach(() => {
    clearUsStockCacheForTests();
    vi.restoreAllMocks();
  });

  it("coalesces concurrent requests for the same bucket and ticker", async () => {
    let resolveRes!: (v: Response) => void;
    const gate = new Promise<Response>((r) => {
      resolveRes = r;
    });
    const fetchSpy = vi.fn(async () => gate) as unknown as typeof fetch;
    const now = Date.UTC(2026, 11, 15, 22, 0);
    const t = Math.floor(Date.UTC(2026, 11, 15, 21, 0) / 1000);

    const p1 = fetchUsStockQuoteSingleFlight(
      "brk-b",
      "test-key",
      fetchSpy,
      now,
    );
    const p2 = fetchUsStockQuoteSingleFlight(
      "BRK.B.US",
      "test-key",
      fetchSpy,
      now,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      `${FINNHUB_QUOTE_URL}?symbol=BRK.B`,
      expect.objectContaining({
        headers: {
          Accept: "application/json",
          "X-Finnhub-Token": "test-key",
        },
      }),
    );

    resolveRes(
      new Response(JSON.stringify({ c: 456.78, t }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const [q1, q2] = await Promise.all([p1, p2]);
    expect(q1).toEqual({
      code: "BRK.B",
      price: 456.78,
      currency: "USD",
      asOfDate: "2026-12-15",
    });
    expect(q2).toEqual(q1);
  });

  it("clears in-flight entry after error so retries run fresh", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            c: 195.5,
            t: Math.floor(Date.UTC(2026, 11, 15, 21, 0) / 1000),
          }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

    await expect(
      fetchUsStockQuoteSingleFlight("AAPL", "k", fetchSpy),
    ).rejects.toThrow(/過於頻繁/);

    const ok = await fetchUsStockQuoteSingleFlight("AAPL", "k", fetchSpy);
    expect(ok.price).toBe(195.5);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("maps HTTP 401/403, missing API key, and zero quotes to clear messages", async () => {
    await expect(
      fetchUsStockQuoteSingleFlight(
        "AAPL",
        "   ",
        vi.fn() as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/FINNHUB_API_KEY/);

    const unauthSpy = vi.fn(
      async () => new Response("unauthorized", { status: 401 }),
    ) as unknown as typeof fetch;
    await expect(
      fetchUsStockQuoteSingleFlight("AAPL", "bad", unauthSpy),
    ).rejects.toThrow(/無效或權限不足/);

    const zeroSpy = vi.fn(
      async () => new Response(JSON.stringify({ c: 0, t: 0 }), { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      fetchUsStockQuoteSingleFlight("ZZZZ", "k", zeroSpy),
    ).rejects.toThrow(/查無此美股／ETF/);

    const forbiddenSpy = vi.fn(
      async () => new Response("forbidden", { status: 403 }),
    ) as unknown as typeof fetch;
    await expect(
      fetchUsStockQuoteSingleFlight("AAPL", "bad", forbiddenSpy),
    ).rejects.toThrow(/無效或權限不足/);

    const badJsonSpy = vi.fn(
      async () => new Response("not-json", { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      fetchUsStockQuoteSingleFlight("AAPL", "k", badJsonSpy),
    ).rejects.toThrow(/無法解析美股報價/);
  });
});
