/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import {
  createPersonalTransaction,
  MCP_CREATE_PERSONAL_DIRTY_DOMAINS,
  personalTxCreateMcpPayload,
  personalTxEditPath,
} from "./createTransaction";

const NOW = 1_700_000_000_000;
const TODAY = "2026-11-26";

async function seedUserCreate(db: D1Database) {
  await db
    .prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at)
       VALUES ('u1', 'u1@t.example', 'u1', 1, ?)`,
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
       VALUES ('g1', 'u1', 'c1', 'finance:transactions:create', ?)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO funding_locations (
         user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted
       ) VALUES ('u1', 'cash', '現金', 'cash', NULL, 'TWD', 0, NULL, 1, ?, 0)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES ('u1', 'daily', '日常', ?, 0)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
       VALUES ('u1', 'food', 'daily', '餐', 'expense', ?, 0)`,
    )
    .bind(NOW)
    .run();
}

describe("createPersonalTransaction idempotency MCP edit_path", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await seedUserCreate(env.DB);
  });

  it("idempotency replay row matches edit_path from personalTxCreateMcpPayload", async () => {
    const input = {
      date: "2026-11-01",
      amount: 50,
      source_funding_id: "cash",
      category_id: "food",
      idempotency_key: "idem-edit-path",
    };
    const first = await createPersonalTransaction(env.DB, "u1", "g1", input, {
      todayYmd: TODAY,
      nowMs: NOW,
    });
    const second = await createPersonalTransaction(env.DB, "u1", "g1", input, {
      todayYmd: TODAY,
      nowMs: NOW,
    });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) throw new Error("expected create ok");
    expect(second.data.id).toBe(first.data.id);
    const payload = personalTxCreateMcpPayload(second.data);
    expect(payload.edit_path).toBe(personalTxEditPath(first.data.id));
    expect(payload.edit_path).toMatch(/^\/personal\?tx=/);
  });

  it("notifies personal_dirty for the writing user when USER_PRESENCE is bound", async () => {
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

    const created = await createPersonalTransaction(
      env.DB,
      "u1",
      "g1",
      {
        date: "2026-11-01",
        amount: 20,
        source_funding_id: "cash",
        category_id: "food",
      },
      {
        todayYmd: TODAY,
        nowMs: NOW,
        notifyEnv: { USER_PRESENCE: ns },
      },
    );
    expect(created.ok).toBe(true);
    expect(fetches).toEqual([
      {
        userId: "u1",
        body: {
          type: "personal_dirty",
          domains: [...MCP_CREATE_PERSONAL_DIRTY_DOMAINS],
          at: NOW,
        },
      },
    ]);
  });

  it("still succeeds without USER_PRESENCE (FR-003)", async () => {
    const created = await createPersonalTransaction(
      env.DB,
      "u1",
      "g1",
      {
        date: "2026-11-01",
        amount: 20,
        source_funding_id: "cash",
        category_id: "food",
      },
      { todayYmd: TODAY, nowMs: NOW, notifyEnv: {} },
    );
    expect(created.ok).toBe(true);
  });

  it("does not notify again on idempotency hit", async () => {
    const fetches: unknown[] = [];
    const ns = {
      idFromName(name: string) {
        return { name } as unknown as DurableObjectId;
      },
      get() {
        return {
          fetch: async (_url: string, init?: RequestInit) => {
            fetches.push(JSON.parse(String(init?.body || "{}")));
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
          },
        } as unknown as DurableObjectStub;
      },
    } as unknown as DurableObjectNamespace;
    const input = {
      date: "2026-11-01",
      amount: 20,
      source_funding_id: "cash",
      category_id: "food",
      idempotency_key: "idem-no-dup-notify",
    };
    const opts = {
      todayYmd: TODAY,
      nowMs: NOW,
      notifyEnv: { USER_PRESENCE: ns },
    };
    expect(
      (await createPersonalTransaction(env.DB, "u1", "g1", input, opts)).ok,
    ).toBe(true);
    expect(
      (await createPersonalTransaction(env.DB, "u1", "g1", input, opts)).ok,
    ).toBe(true);
    expect(fetches).toHaveLength(1);
  });
});
