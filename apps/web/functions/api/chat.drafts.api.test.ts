/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { confirmOwnedDraft, patchOwnedDraft } from "#fn/chatWrites/confirm";
import { createDraft } from "#fn/chatWrites/drafts";
import { proposeFinanceEvent } from "#fn/chatWrites/propose";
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
import { onRequestPatch as patchDraft } from "./chat/drafts/[id]";
import { onRequestPost as cancelDraft } from "./chat/drafts/[id]/cancel";
import { onRequestPost as confirmDraft } from "./chat/drafts/[id]/confirm";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Api",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { userId: body.user.id, cookie };
}

async function seedCash(db: D1Database, userId: string) {
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '生活', ?, 0)`,
      )
      .bind(userId, now),
    db
      .prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-food', 'g1', '餐飲', 'expense', ?, 0)`,
      )
      .bind(userId, now),
    db
      .prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-misc', 'g1', '雜支', 'expense', ?, 0)`,
      )
      .bind(userId, now),
    db
      .prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'cash1', '現金', 'cash', NULL, 'TWD', 5000, NULL, 1, ?, 0)`,
      )
      .bind(userId, now),
  ]);
}

async function txCount(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND is_deleted = 0",
    )
    .bind(userId)
    .first<{ n: number }>();
  return Number(row?.n || 0);
}

describe("chat draft confirm API", () => {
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

  it("rejects unauthenticated draft writes", async () => {
    const res = await callOnRequest(
      confirmDraft,
      bareRequest("http://localhost/api/chat/drafts/x/confirm", "POST"),
      env,
      { id: "x" },
    );
    expect(res.status).toBe(401);
  });

  it("confirms once, rejects cancel writes, and replays the same result", async () => {
    const user = await registerUser(env, "draft-api@example.com");
    await seedCash(env.DB, user.userId);
    const proposed = await proposeFinanceEvent(env.DB, user.userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲",
      description: "午餐",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const id = proposed.draft.id;

    const patched = await callOnRequest(
      patchDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${id}`,
        "PATCH",
        { fields: { category: "雜支" } },
        user.cookie,
      ),
      env,
      { id },
    );
    expect(patched.status).toBe(200);

    const first = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id },
    );
    expect(first.status).toBe(200);
    const firstBody = await readJson<{
      result: { id: string; view_path: string };
    }>(first);
    expect(firstBody.result.view_path).toContain("/personal?tx=");
    expect(await txCount(env.DB, user.userId)).toBe(1);

    const second = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id },
    );
    expect(second.status).toBe(200);
    const secondBody = await readJson<{ result: { id: string } }>(second);
    expect(secondBody.result.id).toBe(firstBody.result.id);
    expect(await txCount(env.DB, user.userId)).toBe(1);
  });

  it("does not write after cancel, and expired drafts return 409", async () => {
    const user = await registerUser(env, "draft-cancel-api@example.com");
    await seedCash(env.DB, user.userId);
    const proposed = await proposeFinanceEvent(env.DB, user.userId, {
      kind: "personal_cash",
      amount: 90,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;

    const cancelled = await callOnRequest(
      cancelDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}/cancel`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(cancelled.status).toBe(200);
    const confirmCancelled = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(confirmCancelled.status).toBe(409);
    expect(await txCount(env.DB, user.userId)).toBe(0);

    const stale = await createDraft(env.DB, {
      userId: user.userId,
      kind: "personal_cash",
      payload: {
        fields: {
          date: "2026-12-24",
          amount: 50,
          source_funding_id: "cash1",
          category_id: "cat-food",
        },
        missing: [],
        choices: {},
      },
      nowMs: Date.now() - 31 * 60 * 1000,
    });
    const expired = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${stale.id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: stale.id },
    );
    expect(expired.status).toBe(409);
  });

  it("hides another user's draft id", async () => {
    const owner = await registerUser(env, "draft-owner@example.com");
    const other = await registerUser(env, "draft-other@example.com");
    await seedCash(env.DB, owner.userId);
    const proposed = await proposeFinanceEvent(env.DB, owner.userId, {
      kind: "personal_cash",
      amount: 40,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const res = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}/confirm`,
        "POST",
        {},
        other.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(res.status).toBe(404);
    expect(await txCount(env.DB, owner.userId)).toBe(0);
  });

  it("rejects a fabricated draft id without writing", async () => {
    const user = await registerUser(env, "draft-fake@example.com");
    await seedCash(env.DB, user.userId);
    const res = await callOnRequest(
      confirmDraft,
      jsonRequest(
        "http://localhost/api/chat/drafts/model-made-up/confirm",
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: "model-made-up" },
    );
    expect(res.status).toBe(404);
    expect(await txCount(env.DB, user.userId)).toBe(0);
  });

  it("rolls a thrown write back to pending", async () => {
    const user = await registerUser(env, "draft-throw@example.com");
    await seedCash(env.DB, user.userId);
    const proposed = await proposeFinanceEvent(env.DB, user.userId, {
      kind: "personal_cash",
      amount: 80,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const throwingDb = new Proxy(env.DB, {
      get(target, prop, receiver) {
        if (prop === "prepare") {
          return (sql: string) => {
            if (sql.includes("INSERT INTO transactions")) {
              throw new Error("forced write failure");
            }
            return target.prepare(sql);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const failed = await confirmOwnedDraft(
      { DB: throwingDb },
      user.userId,
      proposed.draft.id,
    );
    expect(failed.status).toBe(500);
    const row = await env.DB.prepare(
      "SELECT status, confirmed_ref FROM chat_event_drafts WHERE id = ?",
    )
      .bind(proposed.draft.id)
      .first<{ status: string; confirmed_ref: string | null }>();
    expect(row?.status).toBe("pending");
    expect(row?.confirmed_ref).toBeNull();
    expect(await txCount(env.DB, user.userId)).toBe(0);

    const retry = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(retry.status).toBe(200);
    expect(await txCount(env.DB, user.userId)).toBe(1);
  });

  it("hides another user's draft on PATCH, rejects illegal ids and restricted fields", async () => {
    const owner = await registerUser(env, "draft-patch-owner@example.com");
    const other = await registerUser(env, "draft-patch-other@example.com");
    await seedCash(env.DB, owner.userId);
    const proposed = await proposeFinanceEvent(env.DB, owner.userId, {
      kind: "personal_cash",
      amount: 40,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;

    const stolen = await callOnRequest(
      patchDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}`,
        "PATCH",
        { fields: { amount: 41 } },
        other.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(stolen.status).toBe(404);

    const illegal = await callOnRequest(
      patchDraft,
      jsonRequest(
        "http://localhost/api/chat/drafts/not-a-real-draft",
        "PATCH",
        { fields: { amount: 41 } },
        owner.cookie,
      ),
      env,
      { id: "not-a-real-draft" },
    );
    expect(illegal.status).toBe(404);

    const restricted = await callOnRequest(
      patchDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}`,
        "PATCH",
        { fields: { status: "confirmed", amount: 41 } },
        owner.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(restricted.status).toBe(400);
  });

  it("cancels an expired draft idempotently", async () => {
    const user = await registerUser(env, "draft-expire-cancel@example.com");
    await seedCash(env.DB, user.userId);
    const stale = await createDraft(env.DB, {
      userId: user.userId,
      kind: "personal_cash",
      payload: {
        fields: {
          date: "2026-12-24",
          amount: 50,
          source_funding_id: "cash1",
          category_id: "cat-food",
        },
        missing: [],
        choices: {},
      },
      nowMs: Date.now() - 31 * 60 * 1000,
    });
    const first = await callOnRequest(
      cancelDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${stale.id}/cancel`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: stale.id },
    );
    expect(first.status).toBe(200);
    const second = await callOnRequest(
      cancelDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${stale.id}/cancel`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: stale.id },
    );
    expect(second.status).toBe(200);
  });

  it("writes only once when two confirms race", async () => {
    const user = await registerUser(env, "draft-race@example.com");
    await seedCash(env.DB, user.userId);
    const proposed = await proposeFinanceEvent(env.DB, user.userId, {
      kind: "personal_cash",
      amount: 70,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const [a, b] = await Promise.all([
      confirmOwnedDraft(env, user.userId, proposed.draft.id),
      confirmOwnedDraft(env, user.userId, proposed.draft.id),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses[0] === 200 || statuses[1] === 200).toBe(true);
    expect(await txCount(env.DB, user.userId)).toBe(1);
  });

  it("scopes catalog queries and avoids duplicate catalog loads on propose and patch", async () => {
    const user = await registerUser(env, "draft-scoped-queries@example.com");
    await seedCash(env.DB, user.userId);
    const sqlLog: string[] = [];
    const trackingDb = new Proxy(env.DB, {
      get(target, prop, receiver) {
        if (prop === "prepare") {
          return (sql: string) => {
            sqlLog.push(sql);
            return target.prepare(sql);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });

    const proposed = await proposeFinanceEvent(trackingDb, user.userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲",
      description: "午餐",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;

    const proposeQueries = [...sqlLog];
    expect(
      proposeQueries.some((sql) => /\bFROM\s+instruments\b/i.test(sql)),
    ).toBe(false);
    expect(
      proposeQueries.some((sql) => /\bFROM\s+positions\b/i.test(sql)),
    ).toBe(false);
    expect(proposeQueries.some((sql) => /\bFROM\s+loans\b/i.test(sql))).toBe(
      false,
    );
    expect(proposeQueries.some((sql) => /\bFROM\s+banks\b/i.test(sql))).toBe(
      false,
    );
    expect(
      proposeQueries.some((sql) => /\bFROM\s+portfolio_books\b/i.test(sql)),
    ).toBe(false);
    expect(
      proposeQueries.filter((sql) => /\bFROM\s+categories\b/i.test(sql)).length,
    ).toBe(1);

    sqlLog.length = 0;
    const patched = await patchOwnedDraft(
      trackingDb,
      user.userId,
      proposed.draft.id,
      { description: "晚餐" },
    );
    expect(patched.status).toBe(200);
    expect(sqlLog.some((sql) => /\bFROM\s+instruments\b/i.test(sql))).toBe(
      false,
    );
    expect(sqlLog.some((sql) => /\bFROM\s+positions\b/i.test(sql))).toBe(false);
    expect(sqlLog.some((sql) => /\bFROM\s+loans\b/i.test(sql))).toBe(false);
    expect(sqlLog.some((sql) => /\bFROM\s+banks\b/i.test(sql))).toBe(false);
    expect(sqlLog.some((sql) => /\bFROM\s+portfolio_books\b/i.test(sql))).toBe(
      false,
    );
    expect(
      sqlLog.filter((sql) => /\bFROM\s+categories\b/i.test(sql)).length,
    ).toBe(1);
    expect(
      sqlLog.filter((sql) =>
        /UPDATE\s+chat_event_drafts[\s\S]*RETURNING/i.test(sql),
      ).length,
    ).toBe(1);
  });

  it("rejects replay of a confirmed draft that has no result ref", async () => {
    const user = await registerUser(env, "draft-noref@example.com");
    await seedCash(env.DB, user.userId);
    const proposed = await proposeFinanceEvent(env.DB, user.userId, {
      kind: "personal_cash",
      amount: 60,
      tank: "現金",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    await env.DB.prepare(
      `UPDATE chat_event_drafts
          SET status = 'confirmed', confirmed_ref = NULL
        WHERE id = ?`,
    )
      .bind(proposed.draft.id)
      .run();
    const replay = await callOnRequest(
      confirmDraft,
      jsonRequest(
        `http://localhost/api/chat/drafts/${proposed.draft.id}/confirm`,
        "POST",
        {},
        user.cookie,
      ),
      env,
      { id: proposed.draft.id },
    );
    expect(replay.status).toBe(409);
    expect(await txCount(env.DB, user.userId)).toBe(0);
  });
});
