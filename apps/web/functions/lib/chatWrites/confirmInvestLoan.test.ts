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
import { confirmOwnedDraft } from "./confirm";
import { createDraft } from "./drafts";
import { proposeFinanceEvent } from "./propose";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Invest",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  return body.user.id;
}

describe("confirm invest, portfolio capital, and loan drafts", () => {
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

  it("buys a personal holding from an investable tank", async () => {
    const userId = await registerUser(env, "invest-buy@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
    ]);

    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_invest_buy",
      instrument: "台積電",
      tank: "銀行",
      quantity: 1,
      amount: 1000,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);

    const tank = await env.DB.prepare(
      `SELECT balance FROM funding_locations WHERE user_id = ? AND id = 'bank1'`,
    )
      .bind(userId)
      .first<{ balance: number }>();
    expect(Number(tank?.balance)).toBe(19000);
    const pos = await env.DB.prepare(
      `SELECT quantity FROM positions WHERE user_id = ? AND instrument_id = 'inst1' AND is_deleted = 0`,
    )
      .bind(userId)
      .first<{ quantity: number }>();
    expect(Number(pos?.quantity)).toBe(1);
  });

  it("writes portfolio capital without debiting a personal tank", async () => {
    const userId = await registerUser(env, "book-capital@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO portfolio_books
           (user_id, id, name, currency, status, sharing_paused, updated_at, is_deleted)
         VALUES (?, 'book1', '家庭簿', 'TWD', 'open', 0, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
         VALUES ('book1', ?, 'owner', ?)`,
      ).bind(userId, now),
    ]);

    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "portfolio_capital",
      book: "家庭簿",
      amount: 3000,
      capital_kind: "contribute",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);

    const tank = await env.DB.prepare(
      `SELECT balance FROM funding_locations WHERE user_id = ? AND id = 'bank1'`,
    )
      .bind(userId)
      .first<{ balance: number }>();
    expect(Number(tank?.balance)).toBe(20000);
    const events = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM portfolio_capital_events WHERE book_id = 'book1' AND is_deleted = 0`,
    ).first<{ n: number }>();
    expect(Number(events?.n || 0)).toBe(1);
  });

  it("prepays an open loan with the existing payoff rules", async () => {
    const userId = await registerUser(env, "loan-prepay@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '貸款', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'prin', 'g1', '還本', 'expense', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'int', 'g1', '利息', 'expense', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 50000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO loans
           (user_id, id, name, kind, currency, original_principal, balance, payment_amount,
            payment_day, debit_funding_id, interest_category_id, principal_category_id,
            start_date, end_date, debit_from_date, status, updated_at, is_deleted)
         VALUES (?, 'loan1', '房貸', 'mortgage', 'TWD', 10000, 10000, 1000,
                 1, 'bank1', 'int', 'prin', '2026-01-01', '2030-01-01', '2026-01-01', 'open', ?, 0)`,
      ).bind(userId, now),
    ]);

    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "loan_payoff",
      loan: "房貸",
      principal: 4000,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);
    const loan = await env.DB.prepare(
      `SELECT balance, status FROM loans WHERE user_id = ? AND id = 'loan1'`,
    )
      .bind(userId)
      .first<{ balance: number; status: string }>();
    expect(Number(loan?.balance)).toBe(6000);
    expect(loan?.status).toBe("open");
    const tank = await env.DB.prepare(
      `SELECT balance FROM funding_locations WHERE user_id = ? AND id = 'bank1'`,
    )
      .bind(userId)
      .first<{ balance: number }>();
    expect(Number(tank?.balance)).toBe(46000);
  });

  async function seedBook(userId: string) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO portfolio_books
           (user_id, id, name, currency, status, sharing_paused, updated_at, is_deleted)
         VALUES (?, 'book1', '家庭簿', 'TWD', 'open', 0, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
         VALUES ('book1', ?, 'owner', ?)`,
      ).bind(userId, now),
    ]);
  }

  it("keeps pnl without an amount unconfirmable", async () => {
    const userId = await registerUser(env, "book-pnl-missing@example.com");
    await seedBook(userId);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "portfolio_capital",
      book: "家庭簿",
      capital_kind: "pnl",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    expect(proposed.draft.missing).toContain("amount");
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(400);
    const events = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM portfolio_capital_events WHERE book_id = 'book1'",
    ).first<{ n: number }>();
    expect(Number(events?.n || 0)).toBe(0);
  });

  it("proposes and confirms a negative pnl amount", async () => {
    const userId = await registerUser(env, "book-pnl-loss@example.com");
    await seedBook(userId);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "portfolio_capital",
      book: "家庭簿",
      capital_kind: "pnl",
      amount_text: "虧損 5000",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    expect(proposed.draft.fields.amount).toBe(-5000);
    expect(proposed.draft.missing).not.toContain("amount");
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);
    const event = await env.DB.prepare(
      "SELECT amount, kind FROM portfolio_capital_events WHERE book_id = 'book1'",
    ).first<{ amount: number; kind: string }>();
    expect(event?.kind).toBe("pnl");
    expect(Number(event?.amount)).toBe(-5000);
  });

  it("sells a holding and writes realized PnL to a user category", async () => {
    const userId = await registerUser(env, "invest-sell@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '投資', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-gain', 'g1', '已實現損益', 'income', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
      env.DB.prepare(
        `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, 'pos_inst1', 'inst1', 2, 2000, ?, 0)`,
      ).bind(userId, now),
    ]);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_invest_sell",
      instrument: "台積電",
      tank: "銀行",
      quantity: 1,
      amount: 1200,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);
    const realized = await env.DB.prepare(
      `SELECT category_id, kind FROM transactions
        WHERE user_id = ? AND kind = 'realized'`,
    )
      .bind(userId)
      .first<{ category_id: string; kind: string }>();
    expect(realized?.category_id).toBe("cat-gain");
    const sell = await env.DB.prepare(
      `SELECT category_id FROM transactions WHERE user_id = ? AND kind = 'sell'`,
    )
      .bind(userId)
      .first<{ category_id: string }>();
    expect(sell?.category_id).toBe("system-sell");
  });

  it("does not silently pick an unrelated income category for sell PnL", async () => {
    const userId = await registerUser(env, "invest-sell-fallback@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '生活', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-salary', 'g1', '薪資', 'income', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
      env.DB.prepare(
        `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, 'pos_inst1', 'inst1', 2, 2000, ?, 0)`,
      ).bind(userId, now),
    ]);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_invest_sell",
      instrument: "台積電",
      tank: "銀行",
      quantity: 1,
      amount: 1200,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    expect(proposed.draft.fields.realized_category_id).toBeUndefined();
    expect(proposed.draft.missing).toContain("realized_category");
    expect(
      proposed.draft.choices.realized_category?.map((row) => row.id),
    ).toEqual(["cat-salary"]);
    const blocked = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(blocked.status).toBe(400);
  });

  it("records a cash dividend onto a UI-allowed cash tank", async () => {
    // UI listInvestmentFunding 只接受 cash／bank_account；此案例用現金水箱對齊該規則。
    const userId = await registerUser(env, "invest-div-ok@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '投資', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-div', 'g1', '配息', 'income', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
      env.DB.prepare(
        `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, 'pos_inst1', 'inst1', 2, 2000, ?, 0)`,
      ).bind(userId, now),
    ]);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_dividend_cash",
      instrument: "台積電",
      tank: "銀行",
      amount: 300,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);
    const tank = await env.DB.prepare(
      "SELECT balance FROM funding_locations WHERE user_id = ? AND id = 'bank1'",
    )
      .bind(userId)
      .first<{ balance: number }>();
    expect(Number(tank?.balance)).toBe(20300);
  });

  it("rejects a dividend when there is no existing position", async () => {
    const userId = await registerUser(env, "invest-div-none@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '投資', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-div', 'g1', '配息', 'income', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
    ]);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_dividend_cash",
      instrument: "台積電",
      tank: "銀行",
      amount: 300,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(409);
    const pos = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM positions WHERE user_id = ? AND is_deleted = 0",
    )
      .bind(userId)
      .first<{ n: number }>();
    expect(Number(pos?.n || 0)).toBe(0);
  });

  it("resurrects a soft-deleted position on buy and writes a fee row", async () => {
    const userId = await registerUser(env, "invest-rebuy@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
         VALUES (?, 'g1', '投資', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
         VALUES (?, 'cat-fee', 'g1', '手續費', 'expense', ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
      env.DB.prepare(
        `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, 'pos_inst1', 'inst1', 0, 0, ?, 1)`,
      ).bind(userId, now),
    ]);
    const proposed = await proposeFinanceEvent(env.DB, userId, {
      kind: "personal_invest_buy",
      instrument: "台積電",
      tank: "銀行",
      quantity: 1,
      amount: 1000,
      fee: 20,
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const confirmed = await confirmOwnedDraft(env, userId, proposed.draft.id);
    expect(confirmed.status).toBe(200);
    const pos = await env.DB.prepare(
      `SELECT quantity, is_deleted FROM positions WHERE user_id = ? AND id = 'pos_inst1'`,
    )
      .bind(userId)
      .first<{ quantity: number; is_deleted: number }>();
    expect(pos?.is_deleted).toBe(0);
    expect(Number(pos?.quantity)).toBe(1);
    const fee = await env.DB.prepare(
      `SELECT kind, amount FROM transactions WHERE user_id = ? AND kind = 'fee'`,
    )
      .bind(userId)
      .first<{ kind: string; amount: number }>();
    expect(fee?.kind).toBe("fee");
    expect(Number(fee?.amount)).toBe(-20);
  });

  it("rejects buy confirm when quantity or amount is not positive", async () => {
    const userId = await registerUser(env, "invest-qty@example.com");
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO funding_locations
           (user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted)
         VALUES (?, 'bank1', '銀行', 'cash', NULL, 'TWD', 20000, NULL, 1, ?, 0)`,
      ).bind(userId, now),
      env.DB.prepare(
        `INSERT INTO instruments
           (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, 'inst1', '2330', '台積電', 'TWD', 'stock', 1000, ?, ?, 0)`,
      ).bind(userId, now, now),
    ]);
    const draft = await createDraft(env.DB, {
      userId,
      kind: "personal_invest_buy",
      payload: {
        fields: {
          instrument_id: "inst1",
          cash_funding_id: "bank1",
          quantity: 0,
          amount: 1000,
          date: "2026-12-24",
        },
        missing: [],
        choices: {},
      },
    });
    const confirmed = await confirmOwnedDraft(env, userId, draft.id);
    expect(confirmed.status).toBe(400);
  });

  it("refuses in-book portfolio buy and sell", async () => {
    const userId = await registerUser(env, "book-invest-refuse@example.com");
    await seedBook(userId);
    const buy = await proposeFinanceEvent(env.DB, userId, {
      kind: "portfolio_invest_buy",
      book: "家庭簿",
      instrument: "台積電",
      quantity: 1,
      amount: 1000,
    });
    expect(buy.ok).toBe(false);
    if (buy.ok) return;
    expect(buy.message).toContain("沒有簿內標的買賣");
    const draft = await createDraft(env.DB, {
      userId,
      kind: "portfolio_invest_sell",
      payload: { fields: { book_id: "book1" }, missing: [], choices: {} },
    });
    const confirmed = await confirmOwnedDraft(env, userId, draft.id);
    expect(confirmed.status).toBe(400);
  });

  it("rejects zero or non-finite pnl amounts at confirm", async () => {
    const userId = await registerUser(env, "book-pnl-invalid@example.com");
    await seedBook(userId);
    for (const amount of [0, "nope"] as const) {
      const draft = await createDraft(env.DB, {
        userId,
        kind: "portfolio_capital",
        payload: {
          fields: {
            book_id: "book1",
            book_name: "家庭簿",
            capital_kind: "pnl",
            amount,
            date: "2026-12-24",
          },
          missing: [],
          choices: {},
        },
      });
      const confirmed = await confirmOwnedDraft(env, userId, draft.id);
      expect(confirmed.status).toBe(400);
    }
    const events = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM portfolio_capital_events WHERE book_id = 'book1'",
    ).first<{ n: number }>();
    expect(Number(events?.n || 0)).toBe(0);
  });
});
