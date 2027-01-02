/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { OAuthGrantPrincipal } from "#fn/authz";
import {
  getPortfolioBookHoldings,
  listPortfolioBooks,
  listPortfolioBookTrades,
} from "#fn/mcp/portfolioBookReads";
import { SCOPE_FINANCE_PORTFOLIO_BOOKS_READ } from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";

const NOW = 1_700_000_000_000;
const OWNER = "pb_owner";

function grant(
  overrides: Partial<OAuthGrantPrincipal> = {},
): OAuthGrantPrincipal {
  return {
    kind: "oauth_grant",
    userId: OWNER,
    clientId: "c1",
    grantId: "g1",
    scopes: [SCOPE_FINANCE_PORTFOLIO_BOOKS_READ],
    resource: null,
    ...overrides,
  };
}

async function seedBook(db: D1Database, bookId = "B1") {
  await db
    .prepare(
      "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES (?, ?, ?, 1, ?)",
    )
    .bind(OWNER, "o@t.example", "O", NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES (?, ?, '測試簿', 'TWD', 'open', 0, 1, ?, 0)`,
    )
    .bind(OWNER, bookId, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES (?, ?, 'owner', ?)`,
    )
    .bind(bookId, OWNER, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_capital_events
       (user_id, id, book_id, kind, member_user_id, participant_id, amount, currency, date, note, created_by, updated_at, is_deleted)
       VALUES (?, 'ce1', ?, 'contribute', ?, NULL, 10000, 'TWD', '2026-01-01', NULL, ?, ?, 0)`,
    )
    .bind(OWNER, bookId, OWNER, OWNER, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_instruments
       (user_id, id, book_id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
       VALUES (?, 'i_stock', ?, '2330', '台積電', 'TWD', 'stock', 100, ?, ?, 0),
              (?, 'i_etf', ?, '0050', '元大台灣50', 'TWD', 'etf', 50, ?, ?, 0)`,
    )
    .bind(OWNER, bookId, NOW, NOW, OWNER, bookId, NOW, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_positions
       (user_id, id, book_id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
       VALUES (?, 'p1', ?, 'i_stock', 10, 800, ?, 0),
              (?, 'p2', ?, 'i_etf', 1, 200, ?, 0)`,
    )
    .bind(OWNER, bookId, NOW, OWNER, bookId, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO portfolio_trades
       (user_id, id, book_id, instrument_id, kind, date, quantity, unit_price, amount, fee, realized_pnl, currency, note, created_by, updated_at, is_deleted)
       VALUES (?, 't1', ?, 'i_stock', 'buy', '2026-01-02', 10, 80, 800, 0, NULL, 'TWD', NULL, ?, ?, 0),
              (?, 't2', ?, 'i_stock', 'sell', '2026-02-01', 2, 110, 220, 0, 40, 'TWD', NULL, ?, ?, 0),
              (?, 't3', ?, 'i_stock', 'dividend', '2026-03-01', 0, 0, 30, 0, NULL, 'TWD', NULL, ?, ?, 0)`,
    )
    .bind(
      OWNER,
      bookId,
      OWNER,
      NOW,
      OWNER,
      bookId,
      OWNER,
      NOW,
      OWNER,
      bookId,
      OWNER,
      NOW,
    )
    .run();
}

describe("mcp/portfolioBookReads", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });
  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await seedBook(env.DB);
  });

  it("listPortfolioBooks includes equity summary for accessible books", async () => {
    const res = await listPortfolioBooks(env.DB, grant());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data).toHaveLength(1);
    expect(res.data[0].id).toBe("B1");
    expect(res.data[0].my_equity_native).toBeGreaterThan(0);
    expect(res.data[0].total_equity_native).toBeGreaterThan(0);
  });

  it("getPortfolioBookHoldings summarizes book currency and filters asset_class", async () => {
    const all = await getPortfolioBookHoldings(env.DB, grant(), "B1");
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    expect(all.data.total_market_value).toBeGreaterThan(0);
    expect(all.data.uninvested_cash_ref).toBeGreaterThan(0);

    const etfOnly = await getPortfolioBookHoldings(
      env.DB,
      grant(),
      "B1",
      "etf",
    );
    expect(etfOnly.ok).toBe(true);
    if (!etfOnly.ok) return;
    expect(etfOnly.data.holding_count).toBe(1);
    expect(etfOnly.data.holdings[0]?.asset_class).toBe("etf");
    const uninvestedWithEtfFilter = etfOnly.data.uninvested_cash_ref;
    expect(uninvestedWithEtfFilter).toBe(all.data.uninvested_cash_ref);
  });

  it("getPortfolioBookHoldings totals all instruments before list truncation", async () => {
    const { DB } = env;
    for (let i = 0; i < 55; i++) {
      const id = `i_bulk_${i}`;
      const sym = `S${String(i).padStart(3, "0")}`;
      await DB.prepare(
        `INSERT INTO portfolio_instruments
         (user_id, id, book_id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted)
         VALUES (?, ?, 'B1', ?, ?, 'TWD', 'stock', 10, ?, ?, 0)`,
      )
        .bind(OWNER, id, sym, sym, NOW, NOW)
        .run();
      await DB.prepare(
        `INSERT INTO portfolio_positions
         (user_id, id, book_id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, ?, 'B1', ?, 1, 1, ?, 0)`,
      )
        .bind(OWNER, `p_bulk_${i}`, id, NOW)
        .run();
    }
    const res = await getPortfolioBookHoldings(env.DB, grant(), "B1");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.truncated).toBe(true);
    expect(res.data.holdings).toHaveLength(50);
    expect(res.data.holding_count).toBe(57);
    const expectedMarket = 10 * 100 + 1 * 50 + 55 * 10;
    expect(res.data.total_market_value).toBe(expectedMarket);
  });

  it("listPortfolioBooks counts guest participant capital in total equity", async () => {
    await env.DB.prepare(
      `INSERT INTO portfolio_participants (book_id, id, display_name, linked_user_id, updated_at, is_deleted)
       VALUES ('B1', 'guest1', '訪客', NULL, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_capital_events
       (user_id, id, book_id, kind, member_user_id, participant_id, amount, currency, date, note, created_by, updated_at, is_deleted)
       VALUES (?, 'ce_guest', 'B1', 'contribute', NULL, 'guest1', 5000, 'TWD', '2026-01-02', NULL, ?, ?, 0)`,
    )
      .bind(OWNER, OWNER, NOW)
      .run();
    const res = await listPortfolioBooks(env.DB, grant());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data[0]?.total_equity_native).toBe(15_000);
    expect(res.data[0]?.my_equity_native).toBe(10_000);
    expect(res.data[0]?.my_share_pct).toBeCloseTo(66.67, 1);
  });

  it("listPortfolioBookTrades filters and truncates", async () => {
    const sells = await listPortfolioBookTrades(env.DB, grant(), "B1", {
      type: "sell",
    });
    expect(sells.ok).toBe(true);
    if (!sells.ok) return;
    expect(sells.data.count).toBe(1);
    expect(sells.data.trades[0]?.type).toBe("sell");

    const badFrom = await listPortfolioBookTrades(env.DB, grant(), "B1", {
      from: "bad",
    });
    expect(badFrom.ok).toBe(false);

    for (const badLimit of [0, 201, 1.5]) {
      const invalid = await listPortfolioBookTrades(env.DB, grant(), "B1", {
        limit: badLimit,
      });
      expect(invalid.ok).toBe(false);
      if (invalid.ok) continue;
      expect(invalid.code).toBe("invalid_input");
    }

    for (let i = 0; i < 60; i++) {
      await env.DB.prepare(
        `INSERT INTO portfolio_trades
         (user_id, id, book_id, instrument_id, kind, date, quantity, unit_price, amount, fee, realized_pnl, currency, note, created_by, updated_at, is_deleted)
         VALUES (?, ?, 'B1', 'i_stock', 'buy', '2026-01-03', 1, 1, 1, 0, NULL, 'TWD', NULL, ?, ?, 0)`,
      )
        .bind(OWNER, `t_bulk_${i}`, OWNER, NOW)
        .run();
    }
    const limited = await listPortfolioBookTrades(env.DB, grant(), "B1", {
      limit: 10,
    });
    expect(limited.ok).toBe(true);
    if (!limited.ok) return;
    expect(limited.data.count).toBe(10);
    expect(limited.data.truncated).toBe(true);
  });
});
