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
} from "../test/harness";
import { onRequestPost as register } from "./auth/register";
import { onRequestGet as ledgerCategoriesGet } from "./ledgers/[ledgerId]/categories";
import { onRequestGet as ledgerExpensesGet } from "./ledgers/[ledgerId]/expenses/index";
import { onRequestGet as ledgersGet } from "./ledgers/index";
import { onRequestGet as capitalEventsGet } from "./portfolio-books/[bookId]/capital-events";
import { onRequestGet as portfolioBooksGet } from "./portfolio-books/index";
import { onRequestPost as syncPost } from "./sync";

type Registered = { userId: string; cookie: string; email: string };

async function registerUser(
  env: WorkersTestEnv,
  email: string,
): Promise<Registered> {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Shared",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { userId: body.user.id, cookie, email };
}

async function pushLedgers(
  env: WorkersTestEnv,
  cookie: string,
  changes: Record<string, unknown[]>,
) {
  const res = await callOnRequest(
    syncPost,
    jsonRequest(
      "http://localhost/api/sync?scope=ledgers",
      "POST",
      { changes },
      cookie,
    ),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ rejected: unknown[] }>(res);
  expect(body.rejected).toEqual([]);
}

const NOW = 1758700000000;

function ledgerRow(id: string, name: string, startDate: string) {
  return {
    id,
    name,
    start_date: startDate,
    end_date: null,
    note: null,
    status: "open",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: NOW,
    is_deleted: 0,
  };
}

function expenseRow(
  ledgerId: string,
  categoryId: string,
  id: string,
  date: string,
  actorUserId: string,
  isDeleted = 0,
) {
  return {
    id,
    ledger_id: ledgerId,
    date,
    category_id: categoryId,
    amount_twd: 200,
    amount_foreign: 0,
    foreign_currency: null,
    fee_twd: 0,
    description: "午餐",
    payer: null,
    payer_user_id: actorUserId,
    created_by: actorUserId,
    receipt_url: null,
    receipts: [],
    voice_note_url: null,
    source: "manual",
    settled_tx_id: null,
    entry_type: "expense",
    pay_splits: [{ user_id: actorUserId, amount_twd: 200 }],
    cost_shares: [{ user_id: actorUserId, amount_twd: 200 }],
    updated_at: NOW,
    is_deleted: isDeleted,
  };
}

function bookRow(id: string, name: string, updatedAt: number) {
  return {
    id,
    name,
    currency: "USD",
    status: "open",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: updatedAt,
    is_deleted: 0,
  };
}

function capitalRow(
  bookId: string,
  id: string,
  memberUserId: string,
  date: string,
  isDeleted = 0,
) {
  return {
    id,
    book_id: bookId,
    kind: "contribute",
    member_user_id: memberUserId,
    participant_id: null,
    amount: 100,
    currency: "USD",
    note: null,
    created_by: memberUserId,
    date,
    updated_at: NOW,
    is_deleted: isDeleted,
  };
}

const EXPENSE_DATES = [
  "2026-08-01",
  "2026-08-02",
  "2026-08-03",
  "2026-08-04",
  "2026-08-05",
];

/** u1 owns L1 (5 expenses, 1 tombstoned category) and B1; u2 owns L2 and B2. */
async function seedTwoUsers(env: WorkersTestEnv) {
  const u1 = await registerUser(env, "shared-u1@example.com");
  const u2 = await registerUser(env, "shared-u2@example.com");

  await pushLedgers(env, u1.cookie, {
    ledgers: [
      ledgerRow("L1", "日本行", "2026-08-01"),
      ledgerRow("L-del", "已刪帳本", "2026-07-01"),
    ],
    ledgerCategories: [
      {
        id: "ledcat-1",
        ledger_id: "L1",
        name: "餐飲",
        updated_at: NOW,
        is_deleted: 0,
      },
      {
        id: "ledcat-2",
        ledger_id: "L1",
        name: "交通",
        updated_at: NOW,
        is_deleted: 1,
      },
    ],
    portfolioBooks: [bookRow("B1", "家庭投資簿", NOW)],
  });

  await pushLedgers(env, u1.cookie, {
    ledgerExpenses: EXPENSE_DATES.map((date, i) =>
      expenseRow("L1", "ledcat-1", `exp-${i + 1}`, date, u1.userId),
    ).concat([
      expenseRow("L1", "ledcat-1", "exp-gone", "2026-07-30", u1.userId, 1),
    ]),
    portfolioCapitalEvents: [
      capitalRow("B1", "pce-1", u1.userId, "2026-09-01"),
      capitalRow("B1", "pce-gone", u1.userId, "2026-08-01", 1),
    ],
  });

  await pushLedgers(env, u2.cookie, {
    ledgers: [ledgerRow("L2", "別人的帳本", "2026-08-10")],
    portfolioBooks: [bookRow("B2", "別人的投資簿", NOW)],
  });

  await env.DB.prepare("UPDATE ledgers SET is_deleted = 1 WHERE id = ?")
    .bind("L-del")
    .run();

  return { u1, u2 };
}

type LedgerBody = {
  ledgers: Array<{ id: string; owner_user_id: string; status: string }>;
};
type ExpensesBody = {
  expenses: Array<{
    id: string;
    date: string;
    is_deleted: number;
    pay_splits_json: string | null;
    cost_shares_json: string | null;
  }>;
  nextCursor?: string;
};

describe("shared read routes", () => {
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

  it("rejects every route without a session", async () => {
    const cases = [
      [ledgersGet, "http://localhost/api/ledgers", {}],
      [
        ledgerExpensesGet,
        "http://localhost/api/ledgers/L1/expenses",
        { ledgerId: "L1" },
      ],
      [
        ledgerCategoriesGet,
        "http://localhost/api/ledgers/L1/categories",
        { ledgerId: "L1" },
      ],
      [portfolioBooksGet, "http://localhost/api/portfolio-books", {}],
      [
        capitalEventsGet,
        "http://localhost/api/portfolio-books/B1/capital-events",
        { bookId: "B1" },
      ],
    ] as const;

    for (const [handler, url, params] of cases) {
      const res = await callOnRequest(handler, bareRequest(url), env, params);
      expect(res.status).toBe(401);
    }
  });

  it("lists only accessible containers with owner_user_id", async () => {
    const { u1, u2 } = await seedTwoUsers(env);

    const res = await callOnRequest(
      ledgersGet,
      bareRequest("http://localhost/api/ledgers", "GET", u1.cookie),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<LedgerBody>(res);
    expect(Object.keys(body)).toEqual(["ledgers"]);
    const ids = body.ledgers.map((l) => l.id);
    expect(ids).toContain("L1");
    expect(ids).not.toContain("L2");
    expect(body.ledgers.find((l) => l.id === "L1")?.owner_user_id).toBe(
      u1.userId,
    );

    const booksRes = await callOnRequest(
      portfolioBooksGet,
      bareRequest("http://localhost/api/portfolio-books", "GET", u1.cookie),
      env,
    );
    const booksBody = await readJson<{
      portfolioBooks: Array<{ id: string; owner_user_id: string }>;
    }>(booksRes);
    expect(Object.keys(booksBody)).toEqual(["portfolioBooks"]);
    expect(booksBody.portfolioBooks.map((b) => b.id)).toEqual(["B1"]);
    expect(booksBody.portfolioBooks[0]?.owner_user_id).toBe(u1.userId);

    const otherRes = await callOnRequest(
      ledgersGet,
      bareRequest("http://localhost/api/ledgers", "GET", u2.cookie),
      env,
    );
    const otherBody = await readJson<LedgerBody>(otherRes);
    expect(otherBody.ledgers.map((l) => l.id)).toEqual(["L2"]);
  });

  it("surfaces legacy settled status as closed", async () => {
    const { u1 } = await seedTwoUsers(env);
    await env.DB.prepare("UPDATE ledgers SET status = 'settled' WHERE id = ?")
      .bind("L1")
      .run();
    await env.DB.prepare(
      "UPDATE portfolio_books SET status = 'settled' WHERE id = ?",
    )
      .bind("B1")
      .run();

    const res = await callOnRequest(
      ledgersGet,
      bareRequest("http://localhost/api/ledgers", "GET", u1.cookie),
      env,
    );
    const body = await readJson<LedgerBody>(res);
    expect(body.ledgers.find((l) => l.id === "L1")?.status).toBe("closed");

    const booksRes = await callOnRequest(
      portfolioBooksGet,
      bareRequest("http://localhost/api/portfolio-books", "GET", u1.cookie),
      env,
    );
    const booksBody = await readJson<{
      portfolioBooks: Array<{ id: string; status: string }>;
    }>(booksRes);
    expect(booksBody.portfolioBooks[0]?.status).toBe("closed");
  });

  it("returns categories and capital events including tombstones", async () => {
    const { u1 } = await seedTwoUsers(env);

    const catRes = await callOnRequest(
      ledgerCategoriesGet,
      bareRequest(
        "http://localhost/api/ledgers/L1/categories",
        "GET",
        u1.cookie,
      ),
      env,
      { ledgerId: "L1" },
    );
    expect(catRes.status).toBe(200);
    const catBody = await readJson<{
      ledgerCategories: Array<{ id: string; is_deleted: number }>;
    }>(catRes);
    expect(Object.keys(catBody)).toEqual(["ledgerCategories"]);
    expect(
      catBody.ledgerCategories.find((c) => c.id === "ledcat-2")?.is_deleted,
    ).toBe(1);

    const capRes = await callOnRequest(
      capitalEventsGet,
      bareRequest(
        "http://localhost/api/portfolio-books/B1/capital-events",
        "GET",
        u1.cookie,
      ),
      env,
      { bookId: "B1" },
    );
    expect(capRes.status).toBe(200);
    const capBody = await readJson<{
      portfolioCapitalEvents: Array<{ id: string; is_deleted: number }>;
    }>(capRes);
    expect(Object.keys(capBody)).toEqual(["portfolioCapitalEvents"]);
    expect(capBody.portfolioCapitalEvents.map((e) => e.id)).toEqual([
      "pce-1",
      "pce-gone",
    ]);
    expect(
      capBody.portfolioCapitalEvents.find((e) => e.id === "pce-gone")
        ?.is_deleted,
    ).toBe(1);
  });

  it("answers 403 for a non-member and 404 for unknown or deleted containers", async () => {
    const { u2 } = await seedTwoUsers(env);

    const forbidden = await callOnRequest(
      ledgerExpensesGet,
      bareRequest("http://localhost/api/ledgers/L1/expenses", "GET", u2.cookie),
      env,
      { ledgerId: "L1" },
    );
    expect(forbidden.status).toBe(403);

    const forbiddenCats = await callOnRequest(
      ledgerCategoriesGet,
      bareRequest(
        "http://localhost/api/ledgers/L1/categories",
        "GET",
        u2.cookie,
      ),
      env,
      { ledgerId: "L1" },
    );
    expect(forbiddenCats.status).toBe(403);

    const forbiddenCapital = await callOnRequest(
      capitalEventsGet,
      bareRequest(
        "http://localhost/api/portfolio-books/B1/capital-events",
        "GET",
        u2.cookie,
      ),
      env,
      { bookId: "B1" },
    );
    expect(forbiddenCapital.status).toBe(403);

    const unknown = await callOnRequest(
      ledgerCategoriesGet,
      bareRequest(
        "http://localhost/api/ledgers/nope/categories",
        "GET",
        u2.cookie,
      ),
      env,
      { ledgerId: "nope" },
    );
    expect(unknown.status).toBe(404);

    const unknownBook = await callOnRequest(
      capitalEventsGet,
      bareRequest(
        "http://localhost/api/portfolio-books/nope/capital-events",
        "GET",
        u2.cookie,
      ),
      env,
      { bookId: "nope" },
    );
    expect(unknownBook.status).toBe(404);
  });

  it("404s a soft-deleted container even for its owner", async () => {
    const { u1 } = await seedTwoUsers(env);
    const res = await callOnRequest(
      ledgerExpensesGet,
      bareRequest(
        "http://localhost/api/ledgers/L-del/expenses",
        "GET",
        u1.cookie,
      ),
      env,
      { ledgerId: "L-del" },
    );
    expect(res.status).toBe(404);
  });

  it("walks the expense cursor chain with no gaps and no repeats", async () => {
    const { u1 } = await seedTwoUsers(env);

    const seen: string[] = [];
    let url = "http://localhost/api/ledgers/L1/expenses?limit=2";
    let pages = 0;
    let lastBody: ExpensesBody | null = null;

    while (pages < 10) {
      const res = await callOnRequest(
        ledgerExpensesGet,
        bareRequest(url, "GET", u1.cookie),
        env,
        { ledgerId: "L1" },
      );
      expect(res.status).toBe(200);
      const body = await readJson<ExpensesBody>(res);
      lastBody = body;
      pages += 1;
      for (const e of body.expenses) seen.push(e.id);
      if (pages === 1) {
        expect(body.expenses).toHaveLength(2);
        expect(body.nextCursor).toBeTruthy();
      }
      if (!body.nextCursor) break;
      url = `http://localhost/api/ledgers/L1/expenses?limit=2&cursor=${body.nextCursor}`;
    }

    // 5 active + 1 tombstone, ordered date DESC (tombstones occupy page budget).
    expect(seen).toEqual([
      "exp-5",
      "exp-4",
      "exp-3",
      "exp-2",
      "exp-1",
      "exp-gone",
    ]);
    expect(new Set(seen).size).toBe(seen.length);
    expect(lastBody?.nextCursor).toBeUndefined();
    expect(Object.keys(lastBody || {})).toEqual(["expenses"]);
  });

  it("passes split columns through unhydrated and flags tombstones", async () => {
    const { u1 } = await seedTwoUsers(env);
    const res = await callOnRequest(
      ledgerExpensesGet,
      bareRequest("http://localhost/api/ledgers/L1/expenses", "GET", u1.cookie),
      env,
      { ledgerId: "L1" },
    );
    const body = await readJson<ExpensesBody>(res);
    const first = body.expenses.find((e) => e.id === "exp-5");
    expect(typeof first?.pay_splits_json).toBe("string");
    expect(JSON.parse(String(first?.pay_splits_json))[0].user_id).toBe(
      u1.userId,
    );
    expect(typeof first?.cost_shares_json).toBe("string");
    expect(first).not.toHaveProperty("pay_splits");
    expect(body.expenses.find((e) => e.id === "exp-gone")?.is_deleted).toBe(1);
  });

  it("rejects a malformed cursor with 400", async () => {
    const { u1 } = await seedTwoUsers(env);
    const res = await callOnRequest(
      ledgerExpensesGet,
      bareRequest(
        "http://localhost/api/ledgers/L1/expenses?cursor=not-json",
        "GET",
        u1.cookie,
      ),
      env,
      { ledgerId: "L1" },
    );
    expect(res.status).toBe(400);
    expect(await readJson<{ error: string }>(res)).toEqual({
      error: "Invalid cursor",
    });

    const wrongVersion = await callOnRequest(
      ledgerExpensesGet,
      bareRequest(
        `http://localhost/api/ledgers/L1/expenses?cursor=${encodeURIComponent(
          JSON.stringify({ v: 2, d: "2026-08-05", id: "exp-5" }),
        )}`,
        "GET",
        u1.cookie,
      ),
      env,
      { ledgerId: "L1" },
    );
    expect(wrongVersion.status).toBe(400);
  });

  it("clamps limit to [1, 200] and defaults non-numeric values", async () => {
    const { u1 } = await seedTwoUsers(env);

    const page = async (query: string) => {
      const res = await callOnRequest(
        ledgerExpensesGet,
        bareRequest(
          `http://localhost/api/ledgers/L1/expenses${query}`,
          "GET",
          u1.cookie,
        ),
        env,
        { ledgerId: "L1" },
      );
      expect(res.status).toBe(200);
      return readJson<ExpensesBody>(res);
    };

    expect((await page("?limit=0")).expenses).toHaveLength(1);
    expect((await page("?limit=9999")).expenses).toHaveLength(6);
    expect((await page("?limit=abc")).expenses).toHaveLength(6);
    expect((await page("?limit=9999")).nextCursor).toBeUndefined();
  });
});
