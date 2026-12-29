/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_TX_CREATE,
} from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import {
  type CreateLedgerExpenseAuth,
  type CreateLedgerExpenseInput,
  createLedgerExpense,
} from "./createLedgerExpense";

const NOW = 1_700_000_000_000;
const TODAY = "2026-11-09";

async function user(db: D1Database, id: string) {
  await db
    .prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at)
       VALUES (?, ?, ?, 1, ?)`,
    )
    .bind(id, `${id}@t.example`, id, NOW)
    .run();
}

async function seed(
  db: D1Database,
  opts: { status?: string; paused?: number } = {},
) {
  await user(db, "owner");
  await user(db, "editor");
  await user(db, "viewer");
  await db
    .prepare(
      `INSERT INTO ledgers (
        user_id, id, name, start_date, end_date, note, status,
        sharing_paused, sharing_paused_at, updated_at, is_deleted
      ) VALUES ('owner', 'L1', '旅遊', '2026-01-01', NULL, NULL, ?, ?, NULL, ?, 0)`,
    )
    .bind(opts.status ?? "open", opts.paused ?? 0, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L1', 'owner', 'owner', ?),
              ('L1', 'editor', 'editor', ?),
              ('L1', 'viewer', 'viewer', ?)`,
    )
    .bind(NOW, NOW, NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO ledger_categories (user_id, ledger_id, id, name, updated_at, is_deleted)
       VALUES ('owner', 'L1', 'food', '餐', ?, 0)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO oauth_clients (client_id, name, redirect_uris, is_active, created_at)
       VALUES ('c1', 'Bot', 'https://x.test/cb', 1, ?)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO oauth_grants (id, user_id, client_id, scopes, created_at)
       VALUES ('g1', 'editor', 'c1', 'finance:ledger-expenses:create', ?)`,
    )
    .bind(NOW)
    .run();
}

function auth(
  userId: string,
  scopes: readonly string[],
): CreateLedgerExpenseAuth {
  return { userId, grantId: "g1", scopes };
}

function input(
  partial: Partial<CreateLedgerExpenseInput> = {},
): CreateLedgerExpenseInput {
  return {
    ledger_id: "L1",
    date: "2026-11-01",
    amount_twd: 100,
    fee_twd: 10,
    category_id: "food",
    pay_splits: [{ user_id: "editor", amount_twd: 110 }],
    cost_shares: [
      { user_id: "editor", amount_twd: 60 },
      { user_id: "owner", amount_twd: 50 },
    ],
    ...partial,
  };
}

async function counts(db: D1Database) {
  const expenses = await db
    .prepare("SELECT COUNT(*) AS c FROM ledger_expenses")
    .first<{ c: number }>();
  const transactions = await db
    .prepare("SELECT COUNT(*) AS c FROM transactions")
    .first<{ c: number }>();
  return {
    expenses: Number(expenses?.c ?? 0),
    transactions: Number(transactions?.c ?? 0),
  };
}

describe("createLedgerExpense", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("inserts one expense for an editor and replays the same idempotency key", async () => {
    await seed(env.DB);
    const editor = auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]);
    const body = input({ idempotency_key: "k1" });

    const created = await createLedgerExpense(env.DB, editor, body, {
      todayYmd: TODAY,
      nowMs: NOW,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const row = await env.DB.prepare(
      `SELECT user_id, created_by, source, receipt_url, voice_note_url, settled_tx_id, fee_twd
         FROM ledger_expenses WHERE id = ?`,
    )
      .bind(created.data.id)
      .first<{
        user_id: string;
        created_by: string;
        source: string;
        receipt_url: string | null;
        voice_note_url: string | null;
        settled_tx_id: string | null;
        fee_twd: number;
      }>();
    expect(row).toMatchObject({
      user_id: "owner",
      created_by: "editor",
      source: "manual",
      receipt_url: null,
      voice_note_url: null,
      settled_tx_id: null,
      fee_twd: 10,
    });
    expect(created.data.pay_splits).toEqual([
      { user_id: "editor", amount_twd: 110 },
    ]);
    expect(created.data.payer_user_id).toBe("editor");

    const replay = await createLedgerExpense(env.DB, editor, body, {
      todayYmd: TODAY,
      nowMs: NOW,
    });
    expect(replay.ok).toBe(true);
    if (replay.ok) expect(replay.data.id).toBe(created.data.id);

    const conflict = await createLedgerExpense(
      env.DB,
      editor,
      input({
        idempotency_key: "k1",
        amount_twd: 80,
        fee_twd: 0,
        pay_splits: [{ user_id: "editor", amount_twd: 80 }],
        cost_shares: [{ user_id: "editor", amount_twd: 80 }],
      }),
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe("conflict");

    const stored = await env.DB.prepare(
      `SELECT transaction_id FROM oauth_idempotency_keys WHERE idempotency_key = 'k1'`,
    ).first<{ transaction_id: string }>();
    expect(stored?.transaction_id).toBe(created.data.id);
    expect(await counts(env.DB)).toEqual({ expenses: 1, transactions: 0 });
  });

  it("notifies each member when USER_PRESENCE is bound", async () => {
    await seed(env.DB);
    const fetches: { userId: string; body: unknown }[] = [];
    const ns = {
      idFromName(name: string) {
        return { name } as unknown as DurableObjectId;
      },
      get(id: DurableObjectId) {
        const userId = (id as unknown as { name: string }).name;
        return {
          fetch: async (_url: string, init?: RequestInit) => {
            fetches.push({
              userId,
              body: JSON.parse(String(init?.body || "{}")),
            });
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
          },
        } as unknown as DurableObjectStub;
      },
    } as unknown as DurableObjectNamespace;

    const created = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      input(),
      {
        todayYmd: TODAY,
        nowMs: NOW,
        notifyEnv: { DB: env.DB, USER_PRESENCE: ns },
      },
    );
    expect(created.ok).toBe(true);
    expect(fetches.map((row) => row.userId).sort()).toEqual([
      "editor",
      "owner",
      "viewer",
    ]);
    for (const row of fetches) {
      expect(row.body).toEqual({
        type: "ledger_dirty",
        ledgerIds: ["L1"],
        at: NOW,
      });
    }
  });

  it("rejects a personal-create token, bad shares, and a non-party without writing", async () => {
    await seed(env.DB);
    const opts = { todayYmd: TODAY, nowMs: NOW };
    const cases: CreateLedgerExpenseInput[] = [input()];
    const personal = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_TX_CREATE]),
      cases[0] as CreateLedgerExpenseInput,
      opts,
    );
    const badSum = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      input({
        cost_shares: [
          { user_id: "editor", amount_twd: 10 },
          { user_id: "owner", amount_twd: 10 },
        ],
      }),
      opts,
    );
    const stranger = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      input({
        pay_splits: [{ user_id: "stranger", amount_twd: 110 }],
        cost_shares: [{ user_id: "stranger", amount_twd: 110 }],
      }),
      opts,
    );
    expect(personal.ok).toBe(false);
    expect(badSum.ok).toBe(false);
    expect(stranger.ok).toBe(false);

    const emptyCostShares = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      input({ cost_shares: [] }),
      opts,
    );
    const multiPayerWithoutShares = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      input({
        pay_splits: [
          { user_id: "editor", amount_twd: 60 },
          { user_id: "owner", amount_twd: 50 },
        ],
        cost_shares: undefined,
      }),
      opts,
    );
    expect(emptyCostShares.ok).toBe(false);
    expect(multiPayerWithoutShares.ok).toBe(false);
    expect(await counts(env.DB)).toEqual({ expenses: 0, transactions: 0 });
  });

  it("normalizes decimal amount_twd and fee_twd before building default splits", async () => {
    await seed(env.DB);
    const created = await createLedgerExpense(
      env.DB,
      auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
      {
        ledger_id: "L1",
        date: "2026-11-01",
        amount_twd: 0.1 + 0.2,
        fee_twd: 0.1 + 0.2,
        category_id: "food",
      },
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.amount_twd).toBe(0.3);
    expect(created.data.fee_twd).toBe(0.3);
    expect(created.data.pay_splits).toEqual([
      { user_id: "editor", amount_twd: 0.6 },
    ]);
    expect(created.data.cost_shares).toEqual([
      { user_id: "editor", amount_twd: 0.6 },
    ]);
  });

  it("follows owner, editor, paused, and closed write rules", async () => {
    const opts = { todayYmd: TODAY, nowMs: NOW };
    const write = [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE];

    await seed(env.DB);
    const viewer = await createLedgerExpense(
      env.DB,
      auth("viewer", write),
      input({
        pay_splits: [{ user_id: "viewer", amount_twd: 110 }],
        cost_shares: [{ user_id: "viewer", amount_twd: 110 }],
      }),
      opts,
    );
    expect(viewer.ok).toBe(false);
    expect(await counts(env.DB)).toEqual({ expenses: 0, transactions: 0 });

    await resetWorkersTestDb(env);
    await seed(env.DB, { paused: 1 });
    const pausedEditor = await createLedgerExpense(
      env.DB,
      auth("editor", write),
      input(),
      opts,
    );
    expect(pausedEditor.ok).toBe(false);
    expect((await counts(env.DB)).expenses).toBe(0);

    const pausedOwner = await createLedgerExpense(
      env.DB,
      auth("owner", write),
      input({
        pay_splits: [{ user_id: "owner", amount_twd: 110 }],
        cost_shares: [{ user_id: "owner", amount_twd: 110 }],
      }),
      opts,
    );
    expect(pausedOwner.ok).toBe(true);
    expect((await counts(env.DB)).expenses).toBe(1);

    await resetWorkersTestDb(env);
    await seed(env.DB, { status: "closed" });
    const closed = await createLedgerExpense(
      env.DB,
      auth("owner", write),
      input({
        pay_splits: [{ user_id: "owner", amount_twd: 110 }],
        cost_shares: [{ user_id: "owner", amount_twd: 110 }],
      }),
      opts,
    );
    expect(closed.ok).toBe(false);

    await resetWorkersTestDb(env);
    await seed(env.DB, { status: "settled" });
    const settled = await createLedgerExpense(
      env.DB,
      auth("owner", write),
      input({
        pay_splits: [{ user_id: "owner", amount_twd: 110 }],
        cost_shares: [{ user_id: "owner", amount_twd: 110 }],
      }),
      opts,
    );
    expect(settled.ok).toBe(false);
    expect(await counts(env.DB)).toEqual({ expenses: 0, transactions: 0 });
  });

  it("denies write with not_found when oauth_grant resourceConstraints exclude the target ledger", async () => {
    await seed(env.DB);
    const result = await createLedgerExpense(
      env.DB,
      {
        ...auth("editor", [SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]),
        resourceConstraints: { ledgerIds: ["OTHER"] },
      },
      input(),
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("not_found");
      expect(result.message).toBe("共享帳本不存在");
    }
    expect(await counts(env.DB)).toEqual({ expenses: 0, transactions: 0 });
  });

  it("evaluates an explicit user_session principal as user_session without requiring OAuth scopes", async () => {
    await seed(env.DB);
    const result = await createLedgerExpense(
      env.DB,
      {
        userId: "editor",
        grantId: "g1",
        scopes: [],
        principal: {
          kind: "user_session",
          userId: "editor",
          email: "editor@t.example",
          nickname: "editor",
          sessionId: "sess_1",
          authenticatedAt: NOW,
        },
      },
      input(),
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(result.ok).toBe(true);
    expect((await counts(env.DB)).expenses).toBe(1);
  });
});
