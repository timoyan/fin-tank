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
import { currentTaipeiMonth } from "#fn/mcp/projections";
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
} from "../../test/harness";
import { onRequestPost as register } from "../auth/register";
import {
  onRequestGet as historyGet,
  onRequestPost as historyPost,
} from "./net-worth-history";
import {
  onRequestDelete as historyDelete,
  onRequestPut as historyPut,
} from "./net-worth-history/[month]";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "NwUser",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("Missing cookie");
  return { userId: body.user.id, cookie };
}

function callMonth(
  handler: typeof historyPut | typeof historyDelete,
  request: Request,
  env: WorkersTestEnv,
  month: string,
) {
  return handler({
    request,
    env,
    params: { month },
    waitUntil: () => {},
    passThroughOnException: () => {},
    data: {},
    functionPath: "",
    next: async () => new Response("Not Found", { status: 404 }),
  } as unknown as Parameters<typeof handler>[0]);
}

describe("Workers API: /api/stats/net-worth-history", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requires authentication (401) across all endpoints", async () => {
    expect(
      (
        await callOnRequest(
          historyGet,
          bareRequest("http://localhost/api/stats/net-worth-history"),
          env,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await callOnRequest(
          historyPost,
          bareRequest("http://localhost/api/stats/net-worth-history", "POST"),
          env,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await callMonth(
          historyPut,
          jsonRequest(
            "http://localhost/api/stats/net-worth-history/2026-11",
            "PUT",
            {
              tanks_twd: 100,
              portfolio_twd: 0,
              shared_books_twd: 0,
              loans_twd: 0,
            },
          ),
          env,
          "2026-11",
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await callMonth(
          historyDelete,
          bareRequest(
            "http://localhost/api/stats/net-worth-history/2026-11",
            "DELETE",
          ),
          env,
          "2026-11",
        )
      ).status,
    ).toBe(401);
  });

  it("keeps GET strictly pure read, captures current month on POST excluding liability tanks, preserves historical rows, and enforces IDOR", async () => {
    const u1 = await registerUser(env, "nw-u1@example.com");
    const u2 = await registerUser(env, "nw-u2@example.com");
    const now = Date.now();
    const currentMonth = currentTaipeiMonth(now);

    // Seed exchange rate: USD = 0.03125 -> 1 USD = 32 TWD
    await env.DB.prepare(
      `INSERT INTO system_configs (key, value, updated_at) VALUES ('exchange_rates', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
      .bind(JSON.stringify({ rates: { USD: 0.03125 } }), now)
      .run();

    // Default tank_types ('cash', 'credit_card') are already seeded by register
    await env.DB.prepare(
      `INSERT INTO funding_locations (user_id, id, name, kind, currency, balance, updated_at, is_deleted)
       VALUES
         (?, 'tank_cash', '活存', 'cash', 'TWD', 50000, ?, 0),
         (?, 'tank_card', '信用卡', 'credit_card', 'TWD', -12000, ?, 0)`,
    )
      .bind(u1.userId, now, u1.userId, now)
      .run();

    // Seed personal holding: 10 * 100 USD = 1000 USD = 32000 TWD
    await env.DB.prepare(
      `INSERT INTO instruments (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
       VALUES (?, 'inst_us', 'VTI', 'VTI ETF', 'USD', 'etf', 100, ?, ?, 0)`,
    )
      .bind(u1.userId, now, now)
      .run();
    await env.DB.prepare(
      `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
       VALUES (?, 'pos_us', 'inst_us', 10, 900, ?, 0)`,
    )
      .bind(u1.userId, now)
      .run();

    // Seed open & closed & deleted loans
    await env.DB.prepare(
      `INSERT INTO loans
         (user_id, id, name, kind, currency, original_principal, balance, payment_amount, payment_day, debit_funding_id, interest_category_id, principal_category_id, start_date, end_date, debit_from_date, status, updated_at, is_deleted)
       VALUES
         (?, 'loan_open_twd', '房貸', 'mortgage', 'TWD', 500000, 200000, 10000, 1, 'tank_cash', 'c1', 'c2', '2025-01-01', '2035-01-01', '2025-01-01', 'open', ?, 0),
         (?, 'loan_open_usd', '外幣貸', 'other', 'USD', 200, 100, 10, 1, 'tank_cash', 'c1', 'c2', '2025-01-01', '2027-01-01', '2025-01-01', 'open', ?, 0),
         (?, 'loan_closed', '已結清', 'other', 'TWD', 100000, 99999, 10000, 1, 'tank_cash', 'c1', 'c2', '2024-01-01', '2025-01-01', '2024-01-01', 'paid_off', ?, 0),
         (?, 'loan_del', '已刪除', 'other', 'TWD', 100000, 88888, 10000, 1, 'tank_cash', 'c1', 'c2', '2024-01-01', '2025-01-01', '2024-01-01', 'open', ?, 1)`,
    )
      .bind(u1.userId, now, u1.userId, now, u1.userId, now, u1.userId, now)
      .run();

    // Seed historical month for u1 (must never be overwritten by auto-capture)
    await env.DB.prepare(
      `INSERT INTO net_worth_snapshots
         (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at)
       VALUES
         (?, '2025-01', 10000, 20000, 5000, 1000, 'auto', ?),
         (?, '2025-01', 999999, 0, 0, 0, 'manual', ?)`,
    )
      .bind(u1.userId, now - 1000, u2.userId, now - 1000)
      .run();

    // GET must be strictly pure read: returns only existing historical row without creating currentMonth
    const getRes = await callOnRequest(
      historyGet,
      bareRequest(
        "http://localhost/api/stats/net-worth-history",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(getRes.status).toBe(200);
    const getBody = await readJson<{
      current_month: string;
      snapshots: Array<{
        year_month: string;
        tanks_twd: number;
        portfolio_twd: number;
        shared_books_twd: number;
        loans_twd: number;
        total_twd: number;
        net_after_loans_twd: number;
        source: string;
      }>;
    }>(getRes);

    expect(getBody.current_month).toBe(currentMonth);
    expect(getBody.snapshots.map((s) => s.year_month)).toEqual(["2025-01"]);
    expect(getBody.snapshots[0].tanks_twd).toBe(10000);

    // POST explicitly captures current month excluding credit card (-12000), adding USD portfolio (32000), summing open loans (200000 + 3200)
    const initialPostRes = await callOnRequest(
      historyPost,
      bareRequest(
        "http://localhost/api/stats/net-worth-history",
        "POST",
        u1.cookie,
      ),
      env,
    );
    expect(initialPostRes.status).toBe(200);
    const initialPostBody = await readJson<{
      current_month: string;
      snapshot: {
        year_month: string;
        tanks_twd: number;
        portfolio_twd: number;
        shared_books_twd: number;
        loans_twd: number;
        total_twd: number;
        net_after_loans_twd: number;
        source: string;
      };
    }>(initialPostRes);
    expect(initialPostBody.current_month).toBe(currentMonth);
    expect(initialPostBody.snapshot).toMatchObject({
      year_month: currentMonth,
      tanks_twd: 50000,
      portfolio_twd: 32000,
      shared_books_twd: 0,
      loans_twd: 203200,
      total_twd: 82000,
      net_after_loans_twd: -121200,
      source: "auto",
    });

    // User manually overrides current month
    const putRes = await callMonth(
      historyPut,
      jsonRequest(
        `http://localhost/api/stats/net-worth-history/${currentMonth}`,
        "PUT",
        {
          tanks_twd: 77777,
          portfolio_twd: 11111,
          shared_books_twd: 2222,
          loans_twd: 5000,
        },
        u1.cookie,
      ),
      env,
      currentMonth,
    );
    expect(putRes.status).toBe(200);

    // Subsequent GET must NOT overwrite manual current month
    const getAfterManual = await callOnRequest(
      historyGet,
      bareRequest(
        "http://localhost/api/stats/net-worth-history",
        "GET",
        u1.cookie,
      ),
      env,
    );
    const bodyAfterManual = await readJson<{
      snapshots: Array<{
        year_month: string;
        tanks_twd: number;
        source: string;
      }>;
    }>(getAfterManual);
    const curManual = bodyAfterManual.snapshots.find(
      (s) => s.year_month === currentMonth,
    );
    expect(curManual?.tanks_twd).toBe(77777);
    expect(curManual?.source).toBe("manual");

    // POST force refresh DOES overwrite manual current month back to live 'auto'
    const postRes = await callOnRequest(
      historyPost,
      bareRequest(
        "http://localhost/api/stats/net-worth-history",
        "POST",
        u1.cookie,
      ),
      env,
    );
    expect(postRes.status).toBe(200);
    const postBody = await readJson<{
      snapshot: { tanks_twd: number; source: string };
    }>(postRes);
    expect(postBody.snapshot.tanks_twd).toBe(50000);
    expect(postBody.snapshot.source).toBe("auto");

    // IDOR: u1 cannot delete u2's snapshot (only own 2025-01 deleted; u2 intact)
    const delRes = await callMonth(
      historyDelete,
      bareRequest(
        "http://localhost/api/stats/net-worth-history/2025-01",
        "DELETE",
        u1.cookie,
      ),
      env,
      "2025-01",
    );
    expect(delRes.status).toBe(200);
    const delAgain = await callMonth(
      historyDelete,
      bareRequest(
        "http://localhost/api/stats/net-worth-history/2025-01",
        "DELETE",
        u1.cookie,
      ),
      env,
      "2025-01",
    );
    expect(delAgain.status).toBe(404);

    // GET returns [] when DB empty and does not write a row
    const u2Get = await callOnRequest(
      historyGet,
      bareRequest(
        "http://localhost/api/stats/net-worth-history",
        "GET",
        u2.cookie,
      ),
      env,
    );
    const u2Body = await readJson<{
      snapshots: Array<{ year_month: string; tanks_twd: number }>;
    }>(u2Get);
    expect(u2Body.snapshots).toEqual([
      expect.objectContaining({ year_month: "2025-01", tanks_twd: 999999 }),
    ]);
  });

  it("rejects invalid month, future month, and invalid body with 400", async () => {
    const u1 = await registerUser(env, "nw-val@example.com");
    vi.useFakeTimers();
    // 2026-11-30T16:00:00Z === 2026-12-01 00:00:00 Asia/Taipei
    vi.setSystemTime(new Date("2026-11-30T16:00:00.000Z"));

    const badMonth = await callMonth(
      historyPut,
      jsonRequest(
        "http://localhost/api/stats/net-worth-history/2026-13",
        "PUT",
        { tanks_twd: 0, portfolio_twd: 0, shared_books_twd: 0, loans_twd: 0 },
        u1.cookie,
      ),
      env,
      "2026-13",
    );
    expect(badMonth.status).toBe(400);

    const futureMonth = await callMonth(
      historyPut,
      jsonRequest(
        "http://localhost/api/stats/net-worth-history/2027-01",
        "PUT",
        { tanks_twd: 0, portfolio_twd: 0, shared_books_twd: 0, loans_twd: 0 },
        u1.cookie,
      ),
      env,
      "2027-01",
    );
    expect(futureMonth.status).toBe(400);

    const negLoan = await callMonth(
      historyPut,
      jsonRequest(
        "http://localhost/api/stats/net-worth-history/2026-12",
        "PUT",
        { tanks_twd: 0, portfolio_twd: 0, shared_books_twd: 0, loans_twd: -10 },
        u1.cookie,
      ),
      env,
      "2026-12",
    );
    expect(negLoan.status).toBe(400);

    const okTaipeiDec = await callMonth(
      historyPut,
      jsonRequest(
        "http://localhost/api/stats/net-worth-history/2026-12",
        "PUT",
        {
          tanks_twd: 1000,
          portfolio_twd: 2000,
          shared_books_twd: 0,
          loans_twd: 500,
        },
        u1.cookie,
      ),
      env,
      "2026-12",
    );
    expect(okTaipeiDec.status).toBe(200);
  });
});
