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
import { onRequestGet as bankBillPaymentsGet } from "./bank-bill-payments";
import { onRequestGet as fundingGet } from "./funding";
import { onRequestGet as instrumentsGet } from "./instruments";
import { onRequestGet as retirementGet } from "./retirement";
import { onRequestGet as syncGet, onRequestPost as syncPost } from "./sync";

async function registerUser(
  env: WorkersTestEnv,
  email: string,
  nickname: string,
) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname,
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { userId: body.user.id, cookie };
}

describe("Workers API A2 sync private data", () => {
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

  it("push fundingLocations+transaction → pull; LWW older skip; user isolation", async () => {
    const u1 = await registerUser(env, "sync-a2-u1@example.com", "SyncU1");
    const u2 = await registerUser(env, "sync-a2-u2@example.com", "SyncU2");
    const now = Date.now();

    const fundingLocation = {
      id: "tank_a2",
      name: "活存 A2",
      kind: "cash",
      bank_id: null,
      currency: "TWD",
      balance: 0,
      card_last4: null,
      can_pay: 1,
      updated_at: now,
      is_deleted: 0,
    };
    const tx = {
      id: "tx_a2",
      date: "2026-08-01",
      category_id: "cat_phone",
      amount: -100,
      source_funding_id: "tank_a2",
      dest_funding_id: null,
      description: "手機費",
      currency: "TWD",
      exchange_rate: 1,
      updated_at: now,
      is_deleted: 0,
      kind: "cash",
      position_id: null,
      quantity: null,
    };
    const investTx = {
      id: "tx_a2_buy",
      date: "2026-08-01",
      category_id: "system-buy",
      amount: -500,
      source_funding_id: "tank_a2",
      dest_funding_id: null,
      description: "買入",
      currency: "TWD",
      exchange_rate: 1,
      updated_at: now,
      is_deleted: 0,
      kind: "buy",
      position_id: "pos_1",
      quantity: 1,
    };

    const push1 = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            fundingLocations: [fundingLocation],
            transactions: [tx, investTx],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(push1.status).toBe(200);
    const pushBody = await readJson<{
      success: boolean;
      processed_count: number;
    }>(push1);
    expect(pushBody.success).toBe(true);
    expect(pushBody.processed_count).toBeGreaterThanOrEqual(2);

    const pull1 = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=personal&since=0",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(pull1.status).toBe(200);
    const pullBody = await readJson<{
      invalidate: string[];
      versions: Record<string, number>;
      data: {
        fundingLocations: { id: string; name: string; updated_at: number }[];
        transactions: { id: string; description: string | null }[];
      };
    }>(pull1);
    // P4＋106＋113: covered funding／transactions omitted; no empty-array keys
    expect(pullBody.data.fundingLocations).toBeUndefined();
    expect(pullBody.data.transactions).toBeUndefined();
    expect(pullBody.invalidate).toEqual(
      expect.arrayContaining(["funding", "transactions", "stats"]),
    );
    // 114 heal: versions covers full personal scope
    expect(pullBody.versions.funding).toEqual(expect.any(Number));
    expect(pullBody.versions.transactions).toEqual(expect.any(Number));

    const fundingRes = await callOnRequest(
      fundingGet,
      bareRequest("http://localhost/api/funding", "GET", u1.cookie),
      env,
    );
    expect(fundingRes.status).toBe(200);
    const fundingBody = await readJson<{
      fundingLocations: { id: string; name: string }[];
    }>(fundingRes);
    expect(fundingBody.fundingLocations.some((f) => f.id === "tank_a2")).toBe(
      true,
    );

    // LWW: older update must not overwrite newer row
    const olderPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            fundingLocations: [
              {
                ...fundingLocation,
                name: "應該被略過的舊名",
                updated_at: now - 10_000,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(olderPush.status).toBe(200);

    const fundingAfterLww = await callOnRequest(
      fundingGet,
      bareRequest("http://localhost/api/funding", "GET", u1.cookie),
      env,
    );
    const afterLww = await readJson<{
      fundingLocations: { id: string; name: string }[];
    }>(fundingAfterLww);
    const kept = afterLww.fundingLocations.find((f) => f.id === "tank_a2");
    expect(kept?.name).toBe("活存 A2");

    // User2 must not see user1 private fundingLocations/transactions
    const pullU2 = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=personal&since=0",
        "GET",
        u2.cookie,
      ),
      env,
    );
    expect(pullU2.status).toBe(200);
    const u2Body = await readJson<{
      data: {
        fundingLocations: { id: string }[];
        transactions: { id: string }[];
      };
    }>(pullU2);
    expect(u2Body.data.fundingLocations).toBeUndefined();
    expect(u2Body.data.transactions).toBeUndefined();

    const fundingU2 = await callOnRequest(
      fundingGet,
      bareRequest("http://localhost/api/funding", "GET", u2.cookie),
      env,
    );
    const u2Funding = await readJson<{
      fundingLocations: { id: string }[];
    }>(fundingU2);
    expect(u2Funding.fundingLocations.some((f) => f.id === "tank_a2")).toBe(
      false,
    );
  }, 60_000);

  it("push/pull bankBillPayments with LWW and user isolation", async () => {
    const u1 = await registerUser(env, "sync-bbp-u1@example.com", "BbpU1");
    const u2 = await registerUser(env, "sync-bbp-u2@example.com", "BbpU2");
    const now = Date.now();

    const payment = {
      id: "bbp_a2",
      user_id: u1.userId,
      bank_id: "bank_1",
      bill_year_month: "2026-08",
      amount: 1500,
      currency: "TWD",
      debit_funding_id: "fund_1",
      paid_at: now,
      note: "八月帳單",
      updated_at: now,
      is_deleted: 0,
    };

    const push = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        { changes: { bankBillPayments: [payment] } },
        u1.cookie,
      ),
      env,
    );
    expect(push.status).toBe(200);
    const pushBody = await readJson<{
      success: boolean;
      processed_count: number;
    }>(push);
    expect(pushBody.success).toBe(true);
    expect(pushBody.processed_count).toBeGreaterThanOrEqual(1);

    const pull = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=personal&since=0",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(pull.status).toBe(200);
    const pullBody = await readJson<{
      invalidate: string[];
      data: {
        bankBillPayments: {
          id: string;
          amount: number;
          bill_year_month: string;
        }[];
      };
    }>(pull);
    expect(pullBody.data.bankBillPayments).toBeUndefined();
    expect(pullBody.invalidate).toEqual(
      expect.arrayContaining(["billPayments"]),
    );

    const listRes = await callOnRequest(
      bankBillPaymentsGet,
      bareRequest("http://localhost/api/bank-bill-payments", "GET", u1.cookie),
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody = await readJson<{
      bankBillPayments: {
        id: string;
        amount: number;
        bill_year_month: string;
      }[];
    }>(listRes);
    const row = listBody.bankBillPayments.find((p) => p.id === "bbp_a2");
    expect(row?.amount).toBe(1500);
    expect(row?.bill_year_month).toBe("2026-08");

    const olderPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            bankBillPayments: [
              { ...payment, amount: 1, updated_at: now - 10_000 },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(olderPush.status).toBe(200);

    const listAfter = await callOnRequest(
      bankBillPaymentsGet,
      bareRequest("http://localhost/api/bank-bill-payments", "GET", u1.cookie),
      env,
    );
    const after = await readJson<{
      bankBillPayments: { id: string; amount: number }[];
    }>(listAfter);
    expect(after.bankBillPayments.find((p) => p.id === "bbp_a2")?.amount).toBe(
      1500,
    );

    const listU2 = await callOnRequest(
      bankBillPaymentsGet,
      bareRequest("http://localhost/api/bank-bill-payments", "GET", u2.cookie),
      env,
    );
    const u2Body = await readJson<{
      bankBillPayments: { id: string }[];
    }>(listU2);
    expect(u2Body.bankBillPayments.some((p) => p.id === "bbp_a2")).toBe(false);
  }, 60_000);

  it("US1: shared incremental sync returns new items for member without re-sending old history", async () => {
    const u1 = await registerUser(env, "shared-owner@example.com", "Owner");
    const u2 = await registerUser(env, "shared-member@example.com", "Member");
    const u3 = await registerUser(
      env,
      "shared-stranger@example.com",
      "Stranger",
    );

    // Owner creates ledger and portfolio book
    const pushOwnerOld = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgers: [
              {
                id: "led_us1",
                name: "Shared Trip",
                start_date: "2026-08-01",
                updated_at: 1000,
                is_deleted: 0,
              },
            ],
            ledgerExpenses: [
              {
                id: "exp_old",
                ledger_id: "led_us1",
                category_id: "cat_1",
                amount_twd: 100,
                amount_foreign: 0,
                foreign_currency: null,
                fee_twd: 0,
                description: "Old Expense",
                date: "2026-08-01",
                payer_user_id: u1.userId,
                created_by: u1.userId,
                entry_type: "expense",
                pay_splits: [{ user_id: u1.userId, amount_twd: 100 }],
                cost_shares: [{ user_id: u1.userId, amount_twd: 100 }],
                updated_at: 1000,
                is_deleted: 0,
              },
            ],
            portfolioBooks: [
              {
                id: "book_us1",
                name: "Shared Portfolio",
                currency: "TWD",
                updated_at: 1000,
                is_deleted: 0,
              },
            ],
            portfolioCapitalEvents: [
              {
                id: "cap_old",
                book_id: "book_us1",
                kind: "contribute",
                member_user_id: u1.userId,
                participant_id: null,
                amount: 500,
                currency: "TWD",
                note: null,
                created_by: u1.userId,
                date: "2026-08-01",
                updated_at: 1000,
                is_deleted: 0,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(pushOwnerOld.status).toBe(200);

    // Grant membership to u2
    await env.DB.prepare(
      "INSERT INTO ledger_members (ledger_id, user_id, role, updated_at) VALUES (?, ?, ?, ?)",
    )
      .bind("led_us1", u2.userId, "editor", 1000)
      .run();
    await env.DB.prepare(
      "INSERT INTO portfolio_members (book_id, user_id, role, updated_at) VALUES (?, ?, ?, ?)",
    )
      .bind("book_us1", u2.userId, "editor", 1000)
      .run();

    // Owner pushes new expense and portfolio event at updated_at = 3000
    const pushOwnerNew = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgerExpenses: [
              {
                id: "exp_new",
                ledger_id: "led_us1",
                category_id: "cat_1",
                amount_twd: 250,
                amount_foreign: 0,
                foreign_currency: null,
                fee_twd: 0,
                description: "New Expense",
                date: "2026-08-02",
                payer_user_id: u1.userId,
                created_by: u1.userId,
                entry_type: "expense",
                pay_splits: [{ user_id: u1.userId, amount_twd: 250 }],
                cost_shares: [{ user_id: u1.userId, amount_twd: 250 }],
                updated_at: 3000,
                is_deleted: 0,
              },
            ],
            portfolioCapitalEvents: [
              {
                id: "cap_new",
                book_id: "book_us1",
                kind: "contribute",
                member_user_id: u1.userId,
                participant_id: null,
                amount: 1000,
                currency: "TWD",
                note: null,
                created_by: u1.userId,
                date: "2026-08-02",
                updated_at: 3000,
                is_deleted: 0,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(pushOwnerNew.status).toBe(200);

    // Member pulls with since = 2000 (after old rows, before new rows)
    const pullMember = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=ledgers&since=2000",
        "GET",
        u2.cookie,
      ),
      env,
    );
    expect(pullMember.status).toBe(200);
    const memberBody = await readJson<{
      invalidate: string[];
      data: {
        ledgers: { id: string }[];
        ledgerExpenses: { id: string }[];
        ledgerMembers: { ledger_id: string; user_id: string }[];
        ledgerParticipants: unknown[];
        portfolioBooks: { id: string }[];
        portfolioCapitalEvents: { id: string }[];
        portfolioMembers: { book_id: string; user_id: string }[];
        portfolioParticipants: unknown[];
      };
    }>(pullMember);

    // P4＋105＋113: covered shared entity rows omitted (no empty-array keys)
    expect(memberBody.data.ledgerExpenses).toBeUndefined();
    expect(memberBody.data.portfolioCapitalEvents).toBeUndefined();
    expect(memberBody.data.ledgers).toBeUndefined();
    expect(memberBody.data.portfolioBooks).toBeUndefined();
    expect(memberBody.data.ledgerMembers).toBeUndefined();
    expect(memberBody.data.portfolioMembers).toBeUndefined();
    expect(memberBody.data.ledgerParticipants).toBeUndefined();
    expect(memberBody.data.portfolioParticipants).toBeUndefined();
    expect(memberBody.invalidate).toEqual(
      expect.arrayContaining(["ledgers", "portfolio"]),
    );

    // Non-member stranger pulls
    const pullStranger = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=ledgers&since=0",
        "GET",
        u3.cookie,
      ),
      env,
    );
    expect(pullStranger.status).toBe(200);
    const strangerBody = await readJson<{
      data: {
        ledgers: unknown[];
        ledgerExpenses: unknown[];
        ledgerMembers: unknown[];
        portfolioBooks: unknown[];
        portfolioCapitalEvents: unknown[];
        portfolioMembers: unknown[];
      };
    }>(pullStranger);
    expect(strangerBody.data.ledgers).toBeUndefined();
    expect(strangerBody.data.ledgerExpenses).toBeUndefined();
    expect(strangerBody.data.ledgerMembers).toBeUndefined();
    expect(strangerBody.data.portfolioBooks).toBeUndefined();
    expect(strangerBody.data.portfolioCapitalEvents).toBeUndefined();
    expect(strangerBody.data.portfolioMembers).toBeUndefined();
  }, 60_000);

  it("US2: personal pull omits transactions (106) and avoids OFFSET", async () => {
    const u1 = await registerUser(env, "keyset-u1@example.com", "KeysetUser");
    const now = 1000;

    const txs = ["tx_01", "tx_02", "tx_03", "tx_04", "tx_05"].map((id) => ({
      id,
      date: "2026-08-01",
      category_id: "cat_1",
      amount: -100,
      source_funding_id: "tank_1",
      dest_funding_id: null,
      description: `Tx ${id}`,
      currency: "TWD",
      exchange_rate: 1,
      updated_at: now,
      is_deleted: 0,
      kind: "buy",
      position_id: null,
      quantity: null,
    }));

    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        { changes: { transactions: txs } },
        u1.cookie,
      ),
      env,
    );
    expect(pushRes.status).toBe(200);

    const originalPrepare = env.DB.prepare.bind(env.DB);
    const preparedSqls: string[] = [];
    env.DB.prepare = ((query: string) => {
      preparedSqls.push(query);
      return originalPrepare(query);
    }) as typeof env.DB.prepare;

    const pullRes = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=personal&since=0",
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(pullRes.status).toBe(200);
    const pullBody = await readJson<{
      data: { transactions: { id: string }[] };
      invalidate: string[];
    }>(pullRes);
    expect(pullBody.data.transactions).toBeUndefined();
    expect(pullBody.invalidate).toEqual(
      expect.arrayContaining(["transactions"]),
    );

    for (const sql of preparedSqls) {
      expect(sql.toUpperCase()).not.toContain("OFFSET");
    }

    env.DB.prepare = originalPrepare;
  }, 60_000);

  it("US1 (063): batch probe skips empty tables during incremental sync", async () => {
    const u1 = await registerUser(env, "probe_user@test.local", "ProbeUser");
    const testBaseTime = Date.now() + 100_000;

    // 1. Initial push of 1 transaction in the future of user registration
    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            transactions: [
              {
                id: "tx_probe_1",
                date: "2026-08-30",
                category_id: "cat_1",
                amount: -50,
                source_funding_id: "tank_1",
                dest_funding_id: null,
                description: "Probe Tx",
                currency: "TWD",
                exchange_rate: 1,
                updated_at: testBaseTime + 1000,
                is_deleted: 0,
                kind: "buy",
                position_id: null,
                quantity: null,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(pushRes.status).toBe(200);

    // Spy on DB.prepare using wrapped customEnv
    const emptyQueries: string[] = [];
    const emptyDb = {
      ...env.DB,
      prepare(query: string) {
        emptyQueries.push(query);
        return env.DB.prepare(query);
      },
      async batch(statements: D1PreparedStatement[]) {
        return env.DB.batch(statements);
      },
    };
    const emptyEnv = { ...env, DB: emptyDb as unknown as D1Database };

    // Pull with since = testBaseTime + 2000 (nothing changed after this)
    const emptyPull = await callOnRequest(
      syncGet,
      bareRequest(
        `http://localhost/api/sync?scope=personal&since=${testBaseTime + 2000}`,
        "GET",
        u1.cookie,
      ),
      emptyEnv,
    );
    expect(emptyPull.status).toBe(200);
    const emptyBody = await readJson<{
      data: Record<string, unknown[]>;
    }>(emptyPull);
    expect(emptyBody.data).toEqual({});
    // Residual tables probed empty → no full LIMIT 1000 fetches
    const emptyFullTableQueries = emptyQueries.filter((q) =>
      q.includes("LIMIT 1000"),
    );
    expect(emptyFullTableQueries.length).toBe(0);

    // Pull with since = testBaseTime + 500 (only tx_probe_1 changed)
    const singleQueries: string[] = [];
    const singleDb = {
      ...env.DB,
      prepare(query: string) {
        singleQueries.push(query);
        return env.DB.prepare(query);
      },
      async batch(statements: D1PreparedStatement[]) {
        return env.DB.batch(statements);
      },
    };
    const singleEnv = { ...env, DB: singleDb as unknown as D1Database };

    const singlePull = await callOnRequest(
      syncGet,
      bareRequest(
        `http://localhost/api/sync?scope=personal&since=${testBaseTime + 500}`,
        "GET",
        u1.cookie,
      ),
      singleEnv,
    );
    expect(singlePull.status).toBe(200);
    const singleBody = await readJson<{
      data: {
        transactions: { id: string }[];
        banks: unknown[];
        ledgerCategoryTemplates: unknown[];
      };
      invalidate: string[];
      versions: Record<string, number>;
    }>(singlePull);
    // 106＋107＋113: omitted keys stripped; invalidate still signals dedicated GETs
    expect(singleBody.data.transactions).toBeUndefined();
    expect(singleBody.data.banks).toBeUndefined();
    expect(singleBody.data.ledgerCategoryTemplates).toBeUndefined();
    expect(singleBody.invalidate).toEqual(
      expect.arrayContaining(["transactions"]),
    );
    expect(singleBody.versions.transactions).toEqual(expect.any(Number));
    // 114: echo unchanged watermark → drop domain from invalidate
    const echoVersions = encodeURIComponent(
      JSON.stringify({
        transactions: singleBody.versions.transactions,
        stats: singleBody.versions.stats ?? singleBody.versions.transactions,
        funding:
          singleBody.versions.funding ?? singleBody.versions.transactions,
      }),
    );
    const echoPull = await callOnRequest(
      syncGet,
      bareRequest(
        `http://localhost/api/sync?scope=personal&since=${testBaseTime + 500}&versions=${echoVersions}`,
        "GET",
        u1.cookie,
      ),
      env,
    );
    expect(echoPull.status).toBe(200);
    const echoBody = await readJson<{ invalidate: string[] }>(echoPull);
    expect(echoBody.invalidate).not.toContain("transactions");
    expect(echoBody.invalidate).not.toContain("stats");
    expect(echoBody.invalidate).not.toContain("funding");
    // No residual personal LIMIT dumps (transactions or templates)
    const fullTableQueries = singleQueries.filter((q) =>
      q.includes("LIMIT 1000"),
    );
    expect(fullTableQueries.some((q) => q.includes("FROM transactions"))).toBe(
      false,
    );
    expect(
      fullTableQueries.some((q) =>
        q.includes("FROM ledger_category_templates"),
      ),
    ).toBe(false);
  }, 60_000);

  it("syncs retirement plans/assets/events with LWW conflict protection & invalidate probe", async () => {
    const u1 = await registerUser(env, "sync-ret-u1@example.com", "RetU1");
    const u2 = await registerUser(env, "sync-ret-u2@example.com", "RetU2");
    const t1 = Date.now();
    const t0 = t1 - 5000;

    const push1 = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            retirementPlans: [
              {
                id: "default",
                birth_year: 1988,
                target_retirement_age: 62,
                life_expectancy_age: 92,
                pre_retire_monthly_contribution: -50,
                post_retire_monthly_expense: 0,
                inflation_rate_pct: 2.2,
                cash_return_pct: 1.5,
                invest_pre_return_pct: 6.5,
                invest_post_return_pct: 4.5,
                display_mode: "real",
                target_mode: "final_asset",
                swr_pct: 3.0,
                deduct_pensions_from_target: true,
                target_monthly_passive_income_twd: 90000,
                target_final_asset_twd: 12000000,
                final_asset_checkpoint: "retirement_age",
                linked_funding_ids: ["f1"],
                linked_instrument_ids: [],
                linked_book_ids: [],
                labor_insurance: { enabled: true, avgMonthlySalary: 45800 },
                labor_pension: { enabled: true, currentBalance: 500000 },
                national_pension: { enabled: false },
                updated_at: t1,
                is_deleted: 0,
              },
            ],
            retirementExternalAssets: [
              {
                id: "ret_ext_1",
                name: "儲蓄險",
                category: "insurance",
                current_value_twd: 600000,
                expected_return_pct: 2.5,
                updated_at: t1,
                is_deleted: 0,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(push1.status).toBe(200);

    // Older write rejected by LWW
    const pushStale = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            retirementPlans: [
              {
                id: "default",
                birth_year: 1970,
                updated_at: t0,
                is_deleted: 0,
              },
            ],
          },
        },
        u1.cookie,
      ),
      env,
    );
    expect(pushStale.status).toBe(200);

    const pullU1 = await callOnRequest(
      syncGet,
      bareRequest(
        `http://localhost/api/sync?scope=personal&since=${t0}`,
        "GET",
        u1.cookie,
      ),
      env,
    );
    const pullBody = await readJson<{
      invalidate: string[];
      versions: Record<string, number>;
    }>(pullU1);
    expect(pullBody.invalidate).toContain("retirement");
    expect(pullBody.versions.retirement).toBeGreaterThanOrEqual(t1);

    const getU1 = await callOnRequest(
      retirementGet,
      bareRequest("http://localhost/api/retirement", "GET", u1.cookie),
      env,
    );
    const bodyU1 = await readJson<{
      retirementPlans: Array<{
        birth_year: number;
        pre_retire_monthly_contribution: number;
        post_retire_monthly_expense: number;
        target_mode: string;
        swr_pct: number;
        deduct_pensions_from_target: boolean;
        target_monthly_passive_income_twd: number;
        target_final_asset_twd: number;
        final_asset_checkpoint: string;
      }>;
      retirementExternalAssets: Array<{ id: string }>;
    }>(getU1);
    expect(bodyU1.retirementPlans[0]).toMatchObject({
      birth_year: 1988,
      pre_retire_monthly_contribution: 0,
      post_retire_monthly_expense: 0,
      target_mode: "final_asset",
      swr_pct: 3.0,
      deduct_pensions_from_target: true,
      target_monthly_passive_income_twd: 90000,
      target_final_asset_twd: 12000000,
      final_asset_checkpoint: "retirement_age",
    });
    expect(bodyU1.retirementExternalAssets.map((a) => a.id)).toEqual([
      "ret_ext_1",
    ]);

    const getU2 = await callOnRequest(
      retirementGet,
      bareRequest("http://localhost/api/retirement", "GET", u2.cookie),
      env,
    );
    const bodyU2 = await readJson<{
      retirementPlans: unknown[];
      retirementExternalAssets: unknown[];
    }>(getU2);
    expect(bodyU2.retirementPlans).toEqual([]);
    expect(bodyU2.retirementExternalAssets).toEqual([]);
  }, 60_000);

  it("normalizes unknown retirement category and frequency enums on push", async () => {
    const u = await registerUser(
      env,
      "sync-ret-enum@example.com",
      "RetEnumUser",
    );
    const ts = Date.now();
    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync",
        "POST",
        {
          changes: {
            retirementExternalAssets: [
              {
                id: "ret_ext_enum",
                name: "測試外部資產",
                category: "crypto",
                current_value_twd: 100_000,
                expected_return_pct: 2.5,
                updated_at: ts,
                is_deleted: 0,
              },
            ],
            retirementCashflowEvents: [
              {
                id: "ret_ev_enum",
                name: "測試現金流事件",
                category: "unknown_category",
                direction: "inflow",
                frequency: "weekly",
                amount_twd: 50_000,
                start_age: 50,
                end_age: null,
                is_inflation_adjusted: 1,
                updated_at: ts,
                is_deleted: 0,
              },
            ],
          },
        },
        u.cookie,
      ),
      env,
    );
    expect(pushRes.status).toBe(200);

    const getRes = await callOnRequest(
      retirementGet,
      bareRequest("http://localhost/api/retirement", "GET", u.cookie),
      env,
    );
    expect(getRes.status).toBe(200);
    const body = await readJson<{
      retirementExternalAssets: Array<{ id: string; category: string }>;
      retirementCashflowEvents: Array<{
        id: string;
        category: string;
        frequency: string;
      }>;
    }>(getRes);
    expect(body.retirementExternalAssets).toEqual([
      expect.objectContaining({
        id: "ret_ext_enum",
        category: "insurance",
      }),
    ]);
    expect(body.retirementCashflowEvents).toEqual([
      expect.objectContaining({
        id: "ret_ev_enum",
        category: "milestone",
        frequency: "one_time",
      }),
    ]);
  }, 60_000);

  it("persists tw_stock data_source_provider & normalized code across /api/sync POST + GET", async () => {
    const u = await registerUser(env, "sync-tw-stock@example.com", "TwStock");
    const now = Date.now();

    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            instruments: [
              {
                id: "inst_0050",
                symbol: "0050.TW",
                name: "元大台灣50",
                currency: "TWD",
                asset_class: "etf",
                last_price: 85.5,
                last_price_at: now,
                data_source_provider: "tw_stock",
                data_source_code: "0050.TW",
                last_synced_nav_date: "2026-12-16",
                updated_at: now,
                is_deleted: 0,
              },
              {
                id: "inst_legacy",
                symbol: "LEGACY",
                name: "Legacy",
                currency: "TWD",
                asset_class: "fund",
                last_price: 10,
                last_price_at: now,
                data_source_provider: "eastspring",
                data_source_code: "OLD1",
                last_synced_nav_date: "2026-01-01",
                updated_at: now,
                is_deleted: 0,
              },
            ],
          },
        },
        u.cookie,
      ),
      env,
    );
    expect(pushRes.status).toBe(200);

    const pullRes = await callOnRequest(
      instrumentsGet,
      bareRequest("http://localhost/api/instruments", "GET", u.cookie),
      env,
    );
    expect(pullRes.status).toBe(200);
    const pullBody = await readJson<{
      instruments: Array<{
        id: string;
        data_source_provider: string | null;
        data_source_code: string | null;
        last_synced_nav_date: string | null;
      }>;
    }>(pullRes);

    const tw = pullBody.instruments.find((i) => i.id === "inst_0050");
    expect(tw).toMatchObject({
      data_source_provider: "tw_stock",
      data_source_code: "0050",
      last_synced_nav_date: "2026-12-16",
    });

    const legacy = pullBody.instruments.find((i) => i.id === "inst_legacy");
    expect(legacy).toMatchObject({
      data_source_provider: null,
      data_source_code: null,
      last_synced_nav_date: null,
    });
  }, 60_000);

  it("persists us_stock data_source_provider & normalized code across /api/sync POST + GET", async () => {
    const u = await registerUser(env, "sync-us-stock@example.com", "UsStock");
    const now = Date.now();

    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=personal",
        "POST",
        {
          changes: {
            instruments: [
              {
                id: "inst_brkb",
                symbol: "BRK-B",
                name: "Berkshire Hathaway",
                currency: "USD",
                asset_class: "stock",
                last_price: 456.78,
                last_price_at: now,
                data_source_provider: "us_stock",
                data_source_code: "brk-b",
                last_synced_nav_date: "2026-12-15",
                updated_at: now,
                is_deleted: 0,
              },
            ],
          },
        },
        u.cookie,
      ),
      env,
    );
    expect(pushRes.status).toBe(200);

    const pullRes = await callOnRequest(
      instrumentsGet,
      bareRequest("http://localhost/api/instruments", "GET", u.cookie),
      env,
    );
    expect(pullRes.status).toBe(200);
    const pullBody = await readJson<{
      instruments: Array<{
        id: string;
        data_source_provider: string | null;
        data_source_code: string | null;
        last_synced_nav_date: string | null;
      }>;
    }>(pullRes);

    const us = pullBody.instruments.find((i) => i.id === "inst_brkb");
    expect(us).toMatchObject({
      data_source_provider: "us_stock",
      data_source_code: "BRK.B",
      last_synced_nav_date: "2026-12-15",
    });
  }, 60_000);
});
