/** @vitest-environment node */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  clearOfficialFundCacheForTests,
  todayTaipeiDate,
} from "#fn/officialFundNav";
import {
  clearTwStockCacheForTests,
  TPEX_CLOSE_QUOTES_URL,
  TWSE_OPEN_DATA_CSV_URL,
  twStockCacheBucket,
} from "#fn/twStockQuote";
import {
  clearUsStockCacheForTests,
  FINNHUB_QUOTE_URL,
  usStockCacheBucket,
} from "#fn/usStockQuote";
import {
  bareRequest,
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import { onRequestPost as register } from "./auth/register";
import { onRequestGet as fundNav } from "./fund-nav";

const SAMPLE_SITCA_CODE = "92003102";
const SAMPLE_SITCA_CSV = `\uFEFF日期,基金統編,基金代號,基金名稱,基金淨值,幣別,受益憑證代號
20261222,${SAMPLE_SITCA_CODE},DDO03,瀚亞高科技基金-新臺幣,647.62,新臺幣,TW000T0704Y4
`;

const SAMPLE_TDCC_ISIN = "LU0096353940";
const SAMPLE_TDCC_JSON = [
  {
    "\ufeff基金代碼": "AL001",
    ISINCODE: SAMPLE_TDCC_ISIN,
    基金名稱: "安聯收益成長基金-美元",
    日期: "20261222",
    "基金淨值(金額)": "8.25",
    計價幣別: "美元",
  },
];

function fetchOfficialOk(): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("sitca.org.tw")) {
      return new Response(SAMPLE_SITCA_CSV, { status: 200 });
    }
    if (url.includes("openapi.tdcc.com.tw")) {
      return new Response(JSON.stringify(SAMPLE_TDCC_JSON), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

describe("Workers API: GET /api/fund-nav (sitca_fund & tdcc_fund)", () => {
  let env: WorkersTestEnv;
  let cookie: string | undefined;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    clearOfficialFundCacheForTests();
    clearTwStockCacheForTests();
    try {
      await env.DB.prepare("DELETE FROM market_price_cache").run();
    } catch {
      // ignore
    }
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "fund-nav@example.com",
        password: "password123",
        nickname: "FundNav",
      }),
      env,
    );
    cookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearOfficialFundCacheForTests();
    clearTwStockCacheForTests();
  });

  it("sitca_fund MISS → ok + market_price_cache upsert; same-day second call is DAY without upstream", async () => {
    const fetchSpy = fetchOfficialOk();
    vi.stubGlobal("fetch", fetchSpy);

    const res1 = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=sitca_fund&code=${SAMPLE_SITCA_CODE.toLowerCase()}`,
        "GET",
        cookie,
      ),
      env,
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    const body1 = await readJson<{
      ok: boolean;
      price: number;
      currency: string;
      asOfDate: string;
      code: string;
      fundName?: string;
    }>(res1);
    expect(body1.ok).toBe(true);
    expect(body1.code).toBe(SAMPLE_SITCA_CODE);
    expect(body1.price).toBe(647.62);
    expect(body1.currency).toBe("TWD");
    expect(body1.asOfDate).toBe("2026-12-22");
    expect(body1.fundName).toContain("瀚亞");
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const res2 = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=sitca_fund&code=${SAMPLE_SITCA_CODE}`,
        "GET",
        cookie,
      ),
      env,
    );
    expect(res2.headers.get("X-Cache")).toBe("DAY");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("tdcc_fund MISS → DAY returns actual USD currency from market_price_cache", async () => {
    const fetchSpy = fetchOfficialOk();
    vi.stubGlobal("fetch", fetchSpy);

    const res1 = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=tdcc_fund&code=${SAMPLE_TDCC_ISIN}`,
        "GET",
        cookie,
      ),
      env,
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    const body1 = await readJson<{
      ok: boolean;
      price: number;
      currency: string;
      asOfDate: string;
    }>(res1);
    expect(body1.ok).toBe(true);
    expect(body1.currency).toBe("USD");
    expect(body1.price).toBe(8.25);

    const res2 = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=tdcc_fund&code=${SAMPLE_TDCC_ISIN}`,
        "GET",
        cookie,
      ),
      env,
    );
    expect(res2.headers.get("X-Cache")).toBe("DAY");
    const body2 = await readJson<{ currency: string; price: number }>(res2);
    expect(body2.currency).toBe("USD");
    expect(body2.price).toBe(8.25);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("concurrent same sitca_fund MISS coalesces to one upstream call", async () => {
    let resolveUpstream!: (v: Response) => void;
    const upstreamGate = new Promise<Response>((resolve) => {
      resolveUpstream = resolve;
    });
    const fetchSpy = vi.fn(async () => upstreamGate) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const req = () =>
      callOnRequest(
        fundNav,
        bareRequest(
          `http://localhost/api/fund-nav?provider=sitca_fund&code=${SAMPLE_SITCA_CODE}`,
          "GET",
          cookie,
        ),
        env,
      );

    const p1 = req();
    const p2 = req();
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    resolveUpstream(new Response(SAMPLE_SITCA_CSV, { status: 200 }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.headers.get("X-Cache")).toBe("MISS");
    expect(r2.headers.get("X-Cache")).toBe("MISS");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("legacy fundrich & eastspring providers → 400", async () => {
    const r1 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=fundrich&code=ESI069",
        "GET",
        cookie,
      ),
      env,
    );
    expect(r1.status).toBe(400);

    const r2 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=eastspring&code=ESI069",
        "GET",
        cookie,
      ),
      env,
    );
    expect(r2.status).toBe(400);
  });

  it("invalid code → 400", async () => {
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=sitca_fund&code=ab",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(400);
  });

  it("missing fund in catalog → ok:false", async () => {
    vi.stubGlobal("fetch", fetchOfficialOk());
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=sitca_fund&code=FSI999",
        "GET",
        cookie,
      ),
      env,
    );
    const body = await readJson<{ ok: boolean; error?: string }>(res);
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/查無/);
  });

  it("missing auth → 401", async () => {
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=sitca_fund&code=${SAMPLE_SITCA_CODE}`,
        "GET",
      ),
      env,
    );
    expect(res.status).toBe(401);
  });

  it("stale fetched_on triggers upstream and overwrites", async () => {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO market_price_cache
        (provider, code, price, as_of_date, currency, name, fetched_on, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        "sitca_fund",
        SAMPLE_SITCA_CODE,
        9.99,
        "2026-01-01",
        "TWD",
        "old",
        "2020-01-01",
        1,
      )
      .run();

    const fetchSpy = fetchOfficialOk();
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callOnRequest(
      fundNav,
      bareRequest(
        `http://localhost/api/fund-nav?provider=sitca_fund&code=${SAMPLE_SITCA_CODE}`,
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.headers.get("X-Cache")).toBe("MISS");
    const body = await readJson<{ ok: boolean; price: number }>(res);
    expect(body.price).toBe(647.62);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Workers API: GET /api/fund-nav (tw_stock)", () => {
  let env: WorkersTestEnv;
  let cookie: string | undefined;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    clearOfficialFundCacheForTests();
    clearTwStockCacheForTests();
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "tw-stock@example.com",
        password: "password123",
        nickname: "TwStock",
      }),
      env,
    );
    cookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearTwStockCacheForTests();
  });

  it("invalid Taiwan stock code → 400", async () => {
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=AAPL",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(400);
  });

  it("TWSE MISS → market_price_cache DAY hit on second request", async () => {
    const csv = `\uFEFF日期,證券代號,證券名稱,成交股數,成交金額,開盤價,最高價,最低價,收盤價,漲跌價差,成交筆數\r\n"1151216","0050","元大台灣50","1","1","85","86","84","85.50","0","1"\r\n`;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res1 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=0050.tw",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    const body1 = await readJson<{
      ok: boolean;
      provider: string;
      code: string;
      price: number;
      currency: string;
      asOfDate: string;
      fundName?: string;
    }>(res1);
    expect(body1).toEqual({
      ok: true,
      provider: "tw_stock",
      code: "0050",
      price: 85.5,
      currency: "TWD",
      asOfDate: "2026-12-16",
      fundName: "元大台灣50",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const cachedRow = await env.DB.prepare(
      "SELECT fetched_on FROM market_price_cache WHERE provider = 'tw_stock' AND code = '0050'",
    ).first<{ fetched_on: string }>();
    expect(cachedRow?.fetched_on).toBe(twStockCacheBucket());

    const res2 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=0050",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-Cache")).toBe("DAY");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("TPEx OTC ETF (00679B) fallback MISS → DAY hit", async () => {
    const csv = `\uFEFF日期,證券代號,證券名稱,成交股數,成交金額,開盤價,最高價,最低價,收盤價,漲跌價差,成交筆數\r\n"1151216","2330","台積電","1","1","1040","1050","1035","1050.00","0","1"\r\n`;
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
              Close: "29.40",
            },
          ]),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res1 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=00679B.TWO",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    const body1 = await readJson<{
      ok: boolean;
      code: string;
      price: number;
      fundName?: string;
    }>(res1);
    expect(body1.ok).toBe(true);
    expect(body1.code).toBe("00679B");
    expect(body1.price).toBe(29.4);
    expect(body1.fundName).toBe("元大美債20年");

    const res2 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=00679B",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res2.headers.get("X-Cache")).toBe("DAY");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("halted or missing symbol returns ok:false without writing cache row", async () => {
    const csv = `\uFEFF日期,證券代號,證券名稱,成交股數,成交金額,開盤價,最高價,最低價,收盤價,漲跌價差,成交筆數\r\n"1151216","2330","台積電","0","0","--","--","--","--","0","0"\r\n`;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      if (url === TPEX_CLOSE_QUOTES_URL) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const resHalted = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=2330",
        "GET",
        cookie,
      ),
      env,
    );
    expect(resHalted.status).toBe(200);
    const haltedBody = await readJson<{ ok: boolean; error?: string }>(
      resHalted,
    );
    expect(haltedBody.ok).toBe(false);
    expect(haltedBody.error).toMatch(/無有效收盤價/);

    const cached = await env.DB.prepare(
      "SELECT code FROM market_price_cache WHERE provider = 'tw_stock' AND code = '2330'",
    ).first();
    expect(cached).toBeNull();
  });

  it("legacy plain YYYY-MM-DD fetched_on row misses and refreshes to bucket key", async () => {
    await env.DB.prepare(
      `INSERT OR REPLACE INTO market_price_cache
        (provider, code, price, as_of_date, currency, name, fetched_on, updated_at)
       VALUES ('tw_stock', '0050', 80.0, '2026-12-15', 'TWD', 'old', ?, 1)`,
    )
      .bind(todayTaipeiDate())
      .run();

    const csv = `\uFEFF日期,證券代號,證券名稱,成交股數,成交金額,開盤價,最高價,最低價,收盤價,漲跌價差,成交筆數\r\n"1151216","0050","元大台灣50","1","1","85","86","84","85.80","0","1"\r\n`;
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === TWSE_OPEN_DATA_CSV_URL) {
        return new Response(csv, { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=tw_stock&code=0050",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cache")).toBe("MISS");
    const body = await readJson<{ ok: boolean; price: number }>(res);
    expect(body.price).toBe(85.8);

    const row = await env.DB.prepare(
      "SELECT fetched_on, price FROM market_price_cache WHERE provider = 'tw_stock' AND code = '0050'",
    ).first<{ fetched_on: string; price: number }>();
    expect(row?.fetched_on).toBe(twStockCacheBucket());
    expect(row?.price).toBe(85.8);
  });
});

describe("Workers API: GET /api/fund-nav (us_stock)", () => {
  let env: WorkersTestEnv;
  let cookie: string | undefined;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    clearUsStockCacheForTests();
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "us-stock@example.com",
        password: "password123",
        nickname: "UsStock",
      }),
      env,
    );
    cookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearUsStockCacheForTests();
  });

  it("invalid US stock code → 400", async () => {
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=us_stock&code=0050",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(400);
  });

  it("missing FINNHUB_API_KEY → ok:false without writing cache", async () => {
    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=us_stock&code=AAPL",
        "GET",
        cookie,
      ),
      { ...env, FINNHUB_API_KEY: undefined },
    );
    expect(res.status).toBe(200);
    const body = await readJson<{ ok: boolean; error?: string }>(res);
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/FINNHUB_API_KEY/);

    const cached = await env.DB.prepare(
      "SELECT code FROM market_price_cache WHERE provider = 'us_stock' AND code = 'AAPL'",
    ).first();
    expect(cached).toBeNull();
  });

  it("Finnhub MISS → market_price_cache DAY hit on second request", async () => {
    const t = Math.floor(Date.UTC(2026, 11, 15, 21, 0) / 1000);
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === `${FINNHUB_QUOTE_URL}?symbol=BRK.B`) {
        return new Response(JSON.stringify({ c: 456.78, t }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("not found", { status: 404 });
    }) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const envWithKey = { ...env, FINNHUB_API_KEY: "test-finnhub-key" };
    const res1 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=us_stock&code=brk-b.us",
        "GET",
        cookie,
      ),
      envWithKey,
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    const body1 = await readJson<{
      ok: boolean;
      provider: string;
      code: string;
      price: number;
      currency: string;
      asOfDate: string;
    }>(res1);
    expect(body1).toEqual({
      ok: true,
      provider: "us_stock",
      code: "BRK.B",
      price: 456.78,
      currency: "USD",
      asOfDate: "2026-12-15",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const cachedRow = await env.DB.prepare(
      "SELECT fetched_on, currency FROM market_price_cache WHERE provider = 'us_stock' AND code = 'BRK.B'",
    ).first<{ fetched_on: string; currency: string }>();
    expect(cachedRow?.fetched_on).toBe(usStockCacheBucket());
    expect(cachedRow?.currency).toBe("USD");

    const res2 = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=us_stock&code=BRK.B",
        "GET",
        cookie,
      ),
      envWithKey,
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-Cache")).toBe("DAY");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("upstream failure returns ok:false without polluting cache", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("rate limited", { status: 429 }),
    ) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callOnRequest(
      fundNav,
      bareRequest(
        "http://localhost/api/fund-nav?provider=us_stock&code=VOO",
        "GET",
        cookie,
      ),
      { ...env, FINNHUB_API_KEY: "test-finnhub-key" },
    );
    expect(res.status).toBe(200);
    const body = await readJson<{ ok: boolean; error?: string }>(res);
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/過於頻繁/);

    const cached = await env.DB.prepare(
      "SELECT code FROM market_price_cache WHERE provider = 'us_stock' AND code = 'VOO'",
    ).first();
    expect(cached).toBeNull();
  });
});
