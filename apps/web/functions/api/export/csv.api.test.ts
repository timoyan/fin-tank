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
import { onRequestGet as exportCsvGet } from "./csv";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "CsvUser",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("Missing cookie");
  return { userId: body.user.id, cookie };
}

function parseIdsFromCsv(csv: string): string[] {
  const withoutBom = csv.startsWith("\uFEFF") ? csv.slice(1) : csv;
  const lines = withoutBom.split("\r\n").filter(Boolean);
  return lines.slice(1).map((line) => {
    const parts = line.split(",");
    return parts[parts.length - 1] ?? "";
  });
}

describe("Workers API: GET /api/export/csv", () => {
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

  it("requires authentication (401) and validates query params (400)", async () => {
    const unauth = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=transactions&period=year&year=2026",
      ),
      env,
    );
    expect(unauth.status).toBe(401);

    const { userId, cookie } = await registerUser(env, "csv-val@example.com");

    // Stale session (>10 min since authenticated_at) must return 403 step_up_required.
    const staleAt = Date.now() - 11 * 60 * 1000;
    await env.DB.prepare(
      "UPDATE sessions SET authenticated_at = ? WHERE user_id = ?",
    )
      .bind(staleAt, userId)
      .run();
    const staleRes = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=transactions&period=year&year=2026",
        "GET",
        cookie,
      ),
      env,
    );
    expect(staleRes.status).toBe(403);
    const staleBody = await readJson<{ code?: string }>(staleRes);
    expect(staleBody.code).toBe("step_up_required");

    // Restore fresh step-up window for query param validation checks.
    await env.DB.prepare(
      "UPDATE sessions SET authenticated_at = ? WHERE user_id = ?",
    )
      .bind(Date.now(), userId)
      .run();
    const badQueries = [
      "dataset=invalid&period=year&year=2026",
      "dataset=transactions&period=week&year=2026",
      "dataset=transactions&period=year&year=1969",
      "dataset=transactions&period=year&year=2101",
      "dataset=transactions&period=month&year=2026",
      "dataset=transactions&period=month&year=2026&month=13",
    ];
    for (const q of badQueries) {
      const res = await callOnRequest(
        exportCsvGet,
        bareRequest(`http://localhost/api/export/csv?${q}`, "GET", cookie),
        env,
      );
      expect(res.status).toBe(400);
      const err = await readJson<{ error: string }>(res);
      expect(err.error.length).toBeGreaterThan(0);
    }
  });

  it("returns UTF-8 BOM header-only CSV with no-store and row count 0 for empty period", async () => {
    const { cookie } = await registerUser(env, "csv-empty@example.com");
    const res = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=transactions&period=month&year=2026&month=12",
        "GET",
        cookie,
      ),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="fin-tank-transactions-2026-12.csv"',
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Export-Row-Count")).toBe("0");

    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);
  });

  it("enforces multi-user isolation, preserves soft-deleted dimensions, detects DRIP, handles Dec rollover, and partitions MECE", async () => {
    const u1 = await registerUser(env, "csv-u1@example.com");
    const u2 = await registerUser(env, "csv-u2@example.com");
    const now = Date.now();

    await env.DB.prepare(
      `INSERT INTO banks (user_id, id, name, updated_at, is_deleted)
       VALUES (?, 'bank_old', '舊銀行', ?, 1)`,
    )
      .bind(u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO funding_locations (user_id, id, name, kind, bank_id, currency, balance, updated_at, is_deleted)
       VALUES
         (?, 'f_old', '舊帳戶', 'cash', 'bank_old', 'TWD', 0, ?, 1),
         (?, 'f_dst', '儲蓄帳戶', 'cash', NULL, 'TWD', 0, ?, 0)`,
    )
      .bind(u1.userId, now, u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES (?, 'grp_old', '舊群組', ?, 1)`,
    )
      .bind(u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
       VALUES (?, 'cat_old', 'grp_old', '舊科目', 'expense', ?, 1)`,
    )
      .bind(u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO instruments (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
       VALUES (?, 'inst_old', '0056', '元大高股息', 'TWD', 'etf', 35, ?, ?, 1)`,
    )
      .bind(u1.userId, now, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
       VALUES (?, 'pos_old', 'inst_old', 0, 0, ?, 1)`,
    )
      .bind(u1.userId, now)
      .run();

    await env.DB.prepare(
      `INSERT INTO transactions
         (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
       VALUES
         (?, 'tx-cash-1', '2026-12-31', 'cat_old', -120, 'f_old', NULL, '=SUM(1,2)', 'TWD', 1, ?, 0, 'cash', NULL, NULL),
         (?, 'tx-transfer-1', '2026-12-10', NULL, 500, 'f_old', 'f_dst', '轉帳', 'TWD', 1, ?, 0, 'cash', NULL, NULL),
         (?, 'tx-buy-1', '2026-06-10', NULL, -1000, 'f_old', NULL, '買進', 'TWD', 1, ?, 0, 'buy', 'pos_old', 30),
         (?, 'div-pos_old-1', '2026-06-15', NULL, 300, 'f_old', NULL, 'DRIP配息', 'TWD', 1, ?, 0, 'dividend', 'pos_old', NULL),
         (?, 'drip-pos_old-1', '2026-06-15', NULL, -300, 'f_old', NULL, 'DRIP買入', 'TWD', 1, ?, 0, 'buy', 'pos_old', 8),
         (?, 'div-pos_old-2', '2026-12-20', NULL, 200, 'f_old', NULL, '現金配息', 'TWD', 1, ?, 0, 'dividend', 'pos_old', NULL),
         (?, 'tx-next-year', '2027-01-01', 'cat_old', -50, 'f_old', NULL, '隔年', 'TWD', 1, ?, 0, 'cash', NULL, NULL),
         (?, 'tx-deleted', '2026-12-05', 'cat_old', -999, 'f_old', NULL, 'deleted', 'TWD', 1, ?, 1, 'cash', NULL, NULL),
         (?, 'tx-u2-1', '2026-12-15', NULL, -888, 'f_u2', NULL, 'other', 'TWD', 1, ?, 0, 'cash', NULL, NULL)`,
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

    // Year MECE check
    const txRes = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=transactions&period=year&year=2026",
        "GET",
        u1.cookie,
      ),
      env,
    );
    const invRes = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=investments&period=year&year=2026",
        "GET",
        u1.cookie,
      ),
      env,
    );
    const divRes = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=dividends&period=year&year=2026",
        "GET",
        u1.cookie,
      ),
      env,
    );

    const txCsv = await txRes.text();
    const invCsv = await invRes.text();
    const divCsv = await divRes.text();

    // Soft-deleted category/group/bank/funding names preserved & formula neutralized
    expect(txCsv).toContain("舊群組");
    expect(txCsv).toContain("舊科目");
    expect(txCsv).toContain("舊銀行 - 舊帳戶");
    expect(txCsv).toContain("'=SUM(1,2)");
    expect(txCsv).not.toContain("tx-u2-1");
    expect(txCsv).not.toContain("tx-deleted");
    expect(txCsv).not.toContain("tx-next-year");

    // Soft-deleted instrument name preserved
    expect(invCsv).toContain("元大高股息");
    expect(invCsv).toContain("配息再投資買入");
    expect(divCsv).toContain("元大高股息");
    expect(divCsv).toContain("再投資");
    expect(divCsv).toContain("現金");

    // MECE: union equals all 6 non-deleted 2026 transactions of u1 with zero duplicates
    const txIds = parseIdsFromCsv(txCsv);
    const invIds = parseIdsFromCsv(invCsv);
    const divIds = parseIdsFromCsv(divCsv);
    const allIds = [...txIds, ...invIds, ...divIds];
    expect(allIds).toHaveLength(6);
    expect(new Set(allIds).size).toBe(6);
    expect(new Set(allIds)).toEqual(
      new Set([
        "tx-cash-1",
        "tx-transfer-1",
        "tx-buy-1",
        "drip-pos_old-1",
        "div-pos_old-1",
        "div-pos_old-2",
      ]),
    );

    // Month Dec rollover check: includes 2026-12-31, excludes 2027-01-01
    const decRes = await callOnRequest(
      exportCsvGet,
      bareRequest(
        "http://localhost/api/export/csv?dataset=transactions&period=month&year=2026&month=12",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(decRes.headers.get("X-Export-Row-Count")).toBe("2");
    const decIds = parseIdsFromCsv(await decRes.text());
    expect(decIds).toEqual(["tx-cash-1", "tx-transfer-1"]);
  });
});
