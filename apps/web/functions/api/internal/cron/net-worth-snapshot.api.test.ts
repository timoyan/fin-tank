/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { previousTaipeiMonth } from "#fn/mcp/netWorthHistory";
import {
  bareRequest,
  callOnRequest,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../../test/harness";
import { onRequestPost as register } from "../../auth/register";
import { onRequestPost as cronPost } from "./net-worth-snapshot";

type CronEnv = WorkersTestEnv & {
  CRON_SECRET?: string;
  IS_TEST?: string;
};

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "CronUser",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  return { userId: body.user.id };
}

function callCron(env: CronEnv, request: Request) {
  return callOnRequest(
    cronPost as unknown as Parameters<typeof callOnRequest>[0],
    request,
    env as WorkersTestEnv,
  );
}

describe("Workers API: POST /api/internal/cron/net-worth-snapshot", () => {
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

  it("fails closed with 503 when CRON_SECRET is unset and 401 when bearer is missing/invalid", async () => {
    const noSecret = await callCron(
      { ...env, CRON_SECRET: "" },
      bareRequest(
        "http://localhost/api/internal/cron/net-worth-snapshot",
        "POST",
      ),
    );
    expect(noSecret.status).toBe(503);

    const missingAuth = await callCron(
      { ...env, CRON_SECRET: "secret-123" },
      bareRequest(
        "http://localhost/api/internal/cron/net-worth-snapshot",
        "POST",
      ),
    );
    expect(missingAuth.status).toBe(401);

    const wrongAuth = await callCron(
      { ...env, CRON_SECRET: "secret-123" },
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer wrong-secret",
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
    );
    expect(wrongAuth.status).toBe(401);
  });

  it("skips on non-first day in Asia/Taipei and archives previous month on the 1st while preserving manual rows", async () => {
    const u1 = await registerUser(env, "cron-u1@example.com");
    const u2 = await registerUser(env, "cron-u2@example.com");
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO funding_locations (user_id, id, name, kind, currency, balance, updated_at, is_deleted)
       VALUES
         (?, 't1', '現金', 'cash', 'TWD', 50000, ?, 0),
         (?, 't2', '現金', 'cash', 'TWD', 80000, ?, 0)`,
    )
      .bind(u1.userId, now, u2.userId, now)
      .run();

    // Seed manual snapshot for u2 in 2026-12 (must NOT be overwritten)
    await env.DB.prepare(
      `INSERT INTO net_worth_snapshots
         (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at)
       VALUES (?, '2026-12', 99999, 0, 0, 0, 'manual', ?)`,
    )
      .bind(u2.userId, now - 1000)
      .run();

    const cronEnv: CronEnv = {
      ...env,
      CRON_SECRET: "secret-123",
      IS_TEST: "1",
    };

    // 2026-12-31T15:59:59Z === 2026-12-31 23:59:59 Asia/Taipei (NOT 1st)
    const skipRes = await callCron(
      cronEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          now_ms: Date.parse("2026-12-31T15:59:59.000Z"),
        }),
      }),
    );
    expect(skipRes.status).toBe(200);
    const skipBody = await readJson<{ skipped: boolean; reason: string }>(
      skipRes,
    );
    expect(skipBody.skipped).toBe(true);
    expect(skipBody.reason).toBe("not_first_of_taipei_month");

    // 2026-12-31T16:05:00Z === 2027-01-01 00:05:00 Asia/Taipei (1st -> archives 2026-12)
    const runRes = await callCron(
      cronEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          now_ms: Date.parse("2026-12-31T16:05:00.000Z"),
        }),
      }),
    );
    expect(runRes.status).toBe(200);
    const runBody = await readJson<{
      skipped: boolean;
      target_month: string;
      total_users: number;
      captured: number;
      skipped_manual: number;
      failed: number;
    }>(runRes);
    expect(runBody).toEqual({
      skipped: false,
      target_month: "2026-12",
      total_users: 2,
      captured: 1,
      skipped_manual: 1,
      failed: 0,
    });

    const u1Row = await env.DB.prepare(
      "SELECT tanks_twd, source FROM net_worth_snapshots WHERE user_id = ? AND year_month = '2026-12'",
    )
      .bind(u1.userId)
      .first<{ tanks_twd: number; source: string }>();
    expect(u1Row).toEqual({ tanks_twd: 50000, source: "auto" });

    const u2Row = await env.DB.prepare(
      "SELECT tanks_twd, source FROM net_worth_snapshots WHERE user_id = ? AND year_month = '2026-12'",
    )
      .bind(u2.userId)
      .first<{ tanks_twd: number; source: string }>();
    expect(u2Row).toEqual({ tanks_twd: 99999, source: "manual" });
  });

  it("validates explicit target_month and rejects future month or malformed JSON with 400", async () => {
    await registerUser(env, "cron-val@example.com");
    const cronEnv: CronEnv = {
      ...env,
      CRON_SECRET: "secret-123",
      IS_TEST: "1",
    };
    const jan1 = Date.parse("2026-12-31T16:05:00.000Z");

    const badJson = await callCron(
      cronEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: "{bad",
      }),
    );
    expect(badJson.status).toBe(400);

    const futureRes = await callCron(
      cronEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ target_month: "2027-02", now_ms: jan1 }),
      }),
    );
    expect(futureRes.status).toBe(400);

    const explicitOk = await callCron(
      cronEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ target_month: "2026-10", now_ms: jan1 }),
      }),
    );
    expect(explicitOk.status).toBe(200);
    const body = await readJson<{ target_month: string; captured: number }>(
      explicitOk,
    );
    expect(body.target_month).toBe("2026-10");
    expect(body.captured).toBe(1);
  });

  it("ignores now_ms override when IS_TEST is unset", async () => {
    await registerUser(env, "cron-prod@example.com");
    const prodEnv: CronEnv = {
      ...env,
      CRON_SECRET: "secret-123",
      IS_TEST: undefined,
    };

    const res = await callCron(
      prodEnv,
      new Request("http://localhost/api/internal/cron/net-worth-snapshot", {
        method: "POST",
        headers: {
          Authorization: "Bearer secret-123",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          force: true,
          now_ms: Date.parse("2025-01-01T00:05:00+08:00"),
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await readJson<{ skipped: boolean; target_month: string }>(
      res,
    );
    expect(body.skipped).toBe(false);
    expect(body.target_month).toBe(previousTaipeiMonth(Date.now()));
    expect(body.target_month).not.toBe("2024-12");
  });
});
