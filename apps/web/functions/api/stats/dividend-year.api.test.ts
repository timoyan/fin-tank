/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import { onRequestGet as dividendYearGet } from "./dividend-year";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "DivUser",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("Missing cookie");
  return { userId: body.user.id, cookie };
}

describe("Workers API: GET /api/stats/dividend-year", () => {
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

  it("requires authentication (401) and validates year query param (400)", async () => {
    const unauth = await callOnRequest(
      dividendYearGet,
      bareRequest("http://localhost/api/stats/dividend-year?year=2026"),
      env,
    );
    expect(unauth.status).toBe(401);

    const { cookie } = await registerUser(env, "div-val@example.com");
    for (const bad of ["", "abc", "2026.5", "1969", "2101"]) {
      const res = await callOnRequest(
        dividendYearGet,
        bareRequest(
          `http://localhost/api/stats/dividend-year?year=${bad}`,
          "GET",
          cookie,
        ),
        env,
      );
      expect(res.status).toBe(400);
    }
  });

  it("isolates users, detects DRIP, excludes deleted dividends, and retains deleted holdings", async () => {
    const u1 = await registerUser(env, "div-u1@example.com");
    const u2 = await registerUser(env, "div-u2@example.com");
    const now = Date.now();

    // Seed u1 instruments, positions (one soft-deleted), and transactions
    await env.DB.prepare(
      `INSERT INTO instruments (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
       VALUES
         (?, 'inst_active', '00878', '國泰永續高股息', 'TWD', 'etf', 22, ?, ?, 0),
         (?, 'inst_sold', '0056', '元大高股息', 'TWD', 'etf', 35, ?, ?, 1)`,
    )
      .bind(u1.userId, now, now, u1.userId, now, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
       VALUES
         (?, 'pos_active', 'inst_active', 1000, 20000, ?, 0),
         (?, 'pos_sold', 'inst_sold', 0, 0, ?, 1)`,
    )
      .bind(u1.userId, now, u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO transactions
         (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
       VALUES
         (?, 'div-pos_active-1', '2026-03-15', 'cat_div', 1000, 'tank1', NULL, '現金配息', 'TWD', 1, ?, 0, 'dividend', 'pos_active', NULL),
         (?, 'div-pos_active-2', '2026-06-15', 'cat_div', 500, 'tank1', NULL, '再投資', 'TWD', 1, ?, 0, 'dividend', 'pos_active', NULL),
         (?, 'drip-pos_active-2', '2026-06-15', 'system-buy', -500, 'tank1', NULL, 'DRIP', 'TWD', 1, ?, 0, 'buy', 'pos_active', 22),
         (?, 'div-pos_sold-3', '2026-01-20', 'cat_div', 300, 'tank1', NULL, '已賣出持倉', 'TWD', 1, ?, 0, 'dividend', 'pos_sold', NULL),
         (?, 'div-pos_active-del', '2026-09-15', 'cat_div', 9999, 'tank1', NULL, 'deleted', 'TWD', 1, ?, 1, 'dividend', 'pos_active', NULL),
         (?, 'div-u2-1', '2026-03-15', 'cat_div', 8888, 'tank2', NULL, 'other user', 'TWD', 1, ?, 0, 'dividend', 'pos_u2', NULL)`,
    )
      .bind(
        u1.userId,
        now,
        u1.userId,
        now,
        u1.userId,
        now,
        u1.userId,
        now,
        u1.userId,
        now,
        u2.userId,
        now,
      )
      .run();

    const res = await callOnRequest(
      dividendYearGet,
      bareRequest(
        "http://localhost/api/stats/dividend-year?year=2026",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<{
      year: number;
      total_twd: number;
      cash_twd: number;
      drip_twd: number;
      payout_count: number;
      instruments: Array<{ instrument_id: string; total_twd: number }>;
      items: Array<{ id: string; is_drip: boolean }>;
    }>(res);

    expect(body.year).toBe(2026);
    expect(body.total_twd).toBe(1800);
    expect(body.cash_twd).toBe(1300);
    expect(body.drip_twd).toBe(500);
    expect(body.payout_count).toBe(3);
    expect(body.instruments.map((i) => i.instrument_id)).toEqual([
      "inst_active",
      "inst_sold",
    ]);
    expect(body.items.find((i) => i.id === "div-pos_active-2")?.is_drip).toBe(
      true,
    );
    expect(body.items.find((i) => i.id === "div-pos_active-1")?.is_drip).toBe(
      false,
    );
  });
});
