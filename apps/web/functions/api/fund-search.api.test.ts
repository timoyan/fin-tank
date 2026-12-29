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
import { clearOfficialFundCacheForTests } from "#fn/officialFundNav";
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
import { onRequestGet as fundSearch } from "./fund-search";

const SAMPLE_SITCA_CSV = `\uFEFF日期,基金統編,基金代號,基金名稱,基金淨值,幣別,受益憑證代號
20261222,12345678,DIOB2,元大台灣卓越50基金,152.34,新臺幣,TW000T0010Y1
20261222,87654321,USDF1,瀚亞美國科技基金-美元,25.67,USD,
`;

describe("Workers API: GET /api/fund-search", () => {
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
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "fund-search@example.com",
        password: "password123",
        nickname: "FundSearch",
      }),
      env,
    );
    cookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearOfficialFundCacheForTests();
  });

  it("requires auth", async () => {
    const res = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=sitca_fund&q=元大",
        "GET",
      ),
      env,
    );
    expect(res.status).toBe(401);
  });

  it("rejects invalid provider, empty query, and invalid currency", async () => {
    const r1 = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=fundrich&q=元大",
        "GET",
        cookie,
      ),
      env,
    );
    expect(r1.status).toBe(400);

    const r2 = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=sitca_fund&q=%20",
        "GET",
        cookie,
      ),
      env,
    );
    expect(r2.status).toBe(400);

    const r3 = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=sitca_fund&q=元大&currency=EUR",
        "GET",
        cookie,
      ),
      env,
    );
    expect(r3.status).toBe(400);
  });

  it("returns matching SITCA funds filtered by currency", async () => {
    const fetchSpy = vi.fn(
      async () => new Response(SAMPLE_SITCA_CSV, { status: 200 }),
    ) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=sitca_fund&q=元大&currency=TWD",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<{
      ok: boolean;
      provider: string;
      results: Array<{
        code: string;
        name: string;
        currency: string;
        price: number;
        asOfDate: string;
      }>;
    }>(res);
    expect(body).toEqual({
      ok: true,
      provider: "sitca_fund",
      results: [
        {
          code: "12345678",
          name: "元大台灣卓越50基金",
          currency: "TWD",
          price: 152.34,
          asOfDate: "2026-12-22",
        },
      ],
    });
  });

  it("returns ok:false on upstream failure", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("server error", { status: 500 }),
    ) as unknown as typeof fetch;
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callOnRequest(
      fundSearch,
      bareRequest(
        "http://localhost/api/fund-search?provider=tdcc_fund&q=安聯",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<{ ok: boolean; error?: string }>(res);
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/500/);
  });
});
