/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { onRequestPost as register } from "../../api/auth/register";
import {
  callOnRequest,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { patchOwnedDraft } from "./confirm";
import { proposeFinanceEvent } from "./propose";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Propose",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  return body.user.id;
}

async function seedCash(
  db: D1Database,
  userId: string,
  tanks: Array<{ id: string; name: string }>,
) {
  const now = Date.now();
  const stmts = [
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
  ];
  for (const tank of tanks) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO funding_locations
             (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
           VALUES (?, ?, ?, 'cash', NULL, 'TWD', 5000, NULL, 1, ?, 0)`,
        )
        .bind(userId, tank.id, tank.name, now),
    );
  }
  await db.batch(stmts);
}

describe("propose personal cash drafts", () => {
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

  it("matches a unique tank and category name", async () => {
    const userId = await registerUser(env, "propose-unique@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲",
      description: "午餐",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.status).toBe("pending");
    expect(result.draft.fields.source_funding_id).toBe("cash1");
    expect(result.draft.fields.category_id).toBe("cat-food");
    expect(result.draft.missing).toEqual([]);
    expect(result.draft.choices.tank?.map((row) => row.id)).toEqual(["cash1"]);
    expect(result.draft.choices.category?.map((row) => row.id)).toEqual([
      "cat-food",
    ]);
  });

  it("keeps catalog choices after propose and patch of a unique match", async () => {
    const userId = await registerUser(env, "propose-choices@example.com");
    await seedCash(env.DB, userId, [
      { id: "cash1", name: "現金" },
      { id: "bank1", name: "銀行" },
    ]);
    await env.DB.prepare(
      `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
       VALUES (?, 'cat-misc', 'g1', '雜支', 'expense', ?, 0)`,
    )
      .bind(userId, Date.now())
      .run();
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲",
      description: "午餐",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.missing).toEqual([]);
    expect(result.draft.choices.tank?.map((row) => row.id).sort()).toEqual([
      "bank1",
      "cash1",
    ]);
    expect(result.draft.choices.category?.map((row) => row.id).sort()).toEqual([
      "cat-food",
      "cat-misc",
    ]);
    const patched = await patchOwnedDraft(env.DB, userId, result.draft.id, {
      source_funding_id: "bank1",
      tank_name: "銀行",
    });
    expect(patched.status).toBe(200);
    const body = (await patched.json()) as {
      draft: {
        fields: { source_funding_id?: string };
        choices: {
          tank?: Array<{ id: string }>;
          category?: Array<{ id: string }>;
        };
      };
    };
    expect(body.draft.fields.source_funding_id).toBe("bank1");
    expect(body.draft.choices.tank?.map((row) => row.id).sort()).toEqual([
      "bank1",
      "cash1",
    ]);
    expect(body.draft.choices.category?.map((row) => row.id).sort()).toEqual([
      "cat-food",
      "cat-misc",
    ]);
  });

  it("asks the user to choose when tank names collide", async () => {
    const userId = await registerUser(env, "propose-many@example.com");
    await seedCash(env.DB, userId, [
      { id: "cash1", name: "現金錢包" },
      { id: "cash2", name: "現金袋" },
    ]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.missing).toContain("tank");
    expect(result.draft.choices.tank?.length).toBe(2);
  });

  it("proposes a credit-card expense onto a payable card tank", async () => {
    const userId = await registerUser(env, "propose-card@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    await env.DB.prepare(
      `INSERT INTO funding_locations
         (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
       VALUES (?, 'card1', '信用卡', 'credit_card', NULL, 'TWD', 0, '1234', 1, ?, 0)`,
    )
      .bind(userId, Date.now())
      .run();
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "信用卡",
      category: "餐飲",
      description: "刷卡午餐",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.fields.source_funding_id).toBe("card1");
    expect(result.draft.fields.cash_flow).toBe("expense");
    expect(result.draft.missing).toEqual([]);
  });

  it("does not treat 收入證明影印費 as income from the description", async () => {
    const userId = await registerUser(env, "propose-income-desc@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 50,
      tank: "現金",
      category: "餐飲",
      description: "收入證明影印費",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.fields.cash_flow).toBe("expense");
    expect(result.draft.fields.category_id).toBe("cat-food");
  });

  it("does not build a confirmable draft when amount is missing", async () => {
    const userId = await registerUser(env, "propose-amount@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      tank: "現金",
      category: "餐飲",
      description: "午餐",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.missing).toContain("amount");
    expect(result.draft.fields.amount).toBeUndefined();
  });

  it("accepts a colloquial kind alias for the bento sentence", async () => {
    const userId = await registerUser(env, "propose-alias@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "支出",
      amount: 120,
      tank: "現金",
      description: "晚餐 便當",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.kind).toBe("personal_cash");
    expect(result.draft.fields.amount).toBe(120);
    expect(result.draft.fields.cash_flow).toBe("expense");
    expect(result.draft.missing).toContain("category");
  });

  it("defaults a missing kind to personal cash when the args are a cash expense", async () => {
    const userId = await registerUser(env, "propose-missing-kind@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      amount: 120,
      tank: "現金",
      description: "晚餐 便當",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.kind).toBe("personal_cash");
    expect(result.draft.fields.tank_name).toBe("(現金)(TWD) 現金");
    expect(result.draft.missing).toContain("category");
  });

  it("infers personal cash when kind is unrecognized but args are a cash expense", async () => {
    const userId = await registerUser(env, "propose-unknown-kind@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "misc_event",
      amount: 120,
      tank: "現金",
      description: "晚餐 便當",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.kind).toBe("personal_cash");
    expect(result.draft.fields.amount).toBe(120);
    expect(result.draft.missing).toContain("category");

    const colloquial = await proposeFinanceEvent(env.DB, userId, {
      kind: "記帳",
      amount: 120,
      tank: "現金",
      description: "晚餐 便當",
    });
    expect(colloquial.ok).toBe(true);
    if (!colloquial.ok) return;
    expect(colloquial.draft.kind).toBe("personal_cash");
  });

  it("prefers the TWD cash tank when 現金 also matches a USD tank", async () => {
    const userId = await registerUser(env, "propose-twd-cash@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金 TWD" }]);
    await env.DB.prepare(
      `INSERT INTO funding_locations
         (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
       VALUES (?, 'cash-usd', '現金 USD', 'cash', NULL, 'USD', 100, NULL, 1, ?, 0)`,
    )
      .bind(userId, Date.now())
      .run();
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "記帳",
      amount: 120,
      tank: "現金",
      description: "晚餐 便當",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.kind).toBe("personal_cash");
    expect(result.draft.fields.source_funding_id).toBe("cash1");
    expect(result.draft.missing).not.toContain("tank");
  });

  it("does not force 記帳 into an expense when the category is income", async () => {
    const userId = await registerUser(
      env,
      "propose-jizhang-income@example.com",
    );
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    await env.DB.prepare(
      `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
       VALUES (?, 'cat-salary', 'g1', '月薪', 'income', ?, 0)`,
    )
      .bind(userId, Date.now())
      .run();
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "記帳",
      amount: 50000,
      tank: "現金",
      category: "月薪",
      description: "薪水",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.kind).toBe("personal_cash");
    expect(result.draft.fields.cash_flow).toBe("income");
    expect(result.draft.fields.category_id).toBe("cat-salary");
    expect(result.draft.missing).not.toContain("category");
  });

  it("matches the Cathay checking account when four tanks are named 活存", async () => {
    const userId = await registerUser(env, "propose-cathay@example.com");
    await seedCash(env.DB, userId, []);
    const now = Date.now();
    const banks = [
      { id: "b-first", name: "第一銀行", tank: "t-first" },
      { id: "b-fubon", name: "富邦銀行", tank: "t-fubon" },
      { id: "b-cathay", name: "國泰世華銀行", tank: "t-cathay" },
      { id: "b-ctbc", name: "中國信託", tank: "t-ctbc" },
    ];
    const stmts = banks.flatMap((bank) => [
      env.DB.prepare(
        `INSERT INTO banks (user_id, id, name, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, 0)`,
      ).bind(userId, bank.id, bank.name, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, ?, '活存', 'bank_account', ?, 'TWD', 8000, NULL, 1, ?, 0)`,
      ).bind(userId, bank.tank, bank.id, now),
    ]);
    await env.DB.batch(stmts);
    const result = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "國泰活存",
      category: "餐飲",
      description: "午餐",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.fields.source_funding_id).toBe("t-cathay");
    expect(result.draft.missing).not.toContain("tank");
    const labels = result.draft.choices.tank?.map((row) => row.name) ?? [];
    expect(
      labels.some(
        (name) => name.includes("國泰世華銀行") && name.includes("活存"),
      ),
    ).toBe(true);
    expect(new Set(labels).size).toBe(4);
  });

  it("fills a missing tank and colloquial date from the user sentence", async () => {
    const userId = await registerUser(env, "propose-utterance@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金 TWD" }]);
    const nowMs = Date.parse("2026-12-26T12:00:00+08:00");
    const result = await proposeFinanceEvent(
      env.DB,
      userId,
      {
        kind: "personal_cash",
        amount: 120,
        category: "餐飲",
        description: "午餐",
        date: "下週",
      },
      nowMs,
      "幫我記昨天午餐 120 現金",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.fields.source_funding_id).toBe("cash1");
    expect(result.draft.fields.date).toBe("2026-12-25");
    expect(result.draft.choices.tank?.[0]?.name).toContain("現金 TWD");
  });

  it("defaults a missing date to today", async () => {
    const userId = await registerUser(env, "propose-today@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const nowMs = Date.parse("2026-12-26T12:00:00+08:00");
    const result = await proposeFinanceEvent(
      env.DB,
      userId,
      {
        kind: "personal_cash",
        amount: 120,
        tank: "現金",
        category: "餐飲",
        description: "午餐",
      },
      nowMs,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.draft.fields.date).toBe("2026-12-26");
  });

  it("includes group_name in category choices when multiple groups share the same name", async () => {
    const userId = await registerUser(env, "propose-cat-group@example.com");
    await seedCash(env.DB, userId, [{ id: "cash1", name: "現金" }]);
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g-food', '餐飲', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g-trans', '交通', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-food-other', 'g-food', '其他', 'expense', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-trans-other', 'g-trans', '其他', 'expense', ?, 0)`,
      ).bind(userId, now),
    ]);

    const ambiguous = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "其他",
      description: "其他支出",
    });
    expect(ambiguous.ok).toBe(true);
    if (!ambiguous.ok) return;
    expect(ambiguous.draft.missing).toContain("category");
    expect(ambiguous.draft.choices.category?.map((row) => row.name)).toEqual(
      expect.arrayContaining(["餐飲 · 其他", "交通 · 其他"]),
    );

    const exactGroup = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_cash",
      amount: 120,
      tank: "現金",
      category: "餐飲 · 其他",
      description: "餐飲其他",
    });
    expect(exactGroup.ok).toBe(true);
    if (!exactGroup.ok) return;
    expect(exactGroup.draft.missing).toEqual([]);
    expect(exactGroup.draft.fields.category_id).toBe("cat-food-other");
    expect(exactGroup.draft.fields.category_name).toBe("餐飲 · 其他");
  });
});
