/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listCategoryGroups } from "#fn/mcp/catalog";
import {
  createCategory,
  createCategoryGroup,
  MAX_CATEGORY_NAME_LENGTH,
  MCP_CREATE_CATEGORY_DIRTY_DOMAINS,
} from "#fn/mcp/createCategory";
import { createPersonalTransaction } from "#fn/mcp/createTransaction";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";

const NOW = 1_700_000_000_000;
const TODAY = "2026-12-21";

async function seedBase(db: D1Database) {
  await db
    .prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at)
       VALUES ('u1', 'u1@t.example', 'u1', 1, ?),
              ('u2', 'u2@t.example', 'u2', 1, ?)`,
    )
    .bind(NOW, NOW)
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
       VALUES ('g1', 'u1', 'c1', 'finance:read finance:transactions:create finance:categories:create', ?)`,
    )
    .bind(NOW)
    .run();
  await db
    .prepare(
      `INSERT INTO funding_locations (
         user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted
       ) VALUES ('u1', 'cash', '現金', 'cash', NULL, 'TWD', 1000, NULL, 1, ?, 0)`,
    )
    .bind(NOW)
    .run();
}

function makeFakePresence() {
  const calls: Array<{ name: string; url: string; body: unknown }> = [];
  const ns = {
    idFromName: (name: string) => name as unknown as DurableObjectId,
    get: (id: DurableObjectId) =>
      ({
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === "string" ? input : input.toString();
          const body = init?.body ? JSON.parse(String(init.body)) : null;
          calls.push({ name: String(id), url, body });
          return new Response("ok", { status: 200 });
        },
      }) as unknown as DurableObjectStub,
  } as unknown as DurableObjectNamespace;
  return { ns, calls };
}

describe("listCategoryGroups & createCategory", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await seedBase(env.DB);
  });

  it("listCategoryGroups returns empty groups and excludes soft-deleted by default", async () => {
    await env.DB.prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES ('u1', 'g-empty', '寵物', ?, 0),
              ('u1', 'g-del', '已刪除群組', ?, 1),
              ('u2', 'g-other', '他人的群組', ?, 0)`,
    )
      .bind(NOW, NOW, NOW)
      .run();

    const active = await listCategoryGroups(env.DB, "u1");
    expect(active).toEqual([{ id: "g-empty", name: "寵物" }]);

    const withDeleted = await listCategoryGroups(env.DB, "u1", {
      includeDeleted: true,
    });
    expect(withDeleted.map((g) => g.id).sort()).toEqual(["g-del", "g-empty"]);
  });

  it("creates a category group, notifies personal_dirty categories, and makes it visible via listCategoryGroups", async () => {
    const presence = makeFakePresence();
    const res = await createCategoryGroup(
      env.DB,
      "u1",
      "g1",
      { name: "  寵物  " },
      { nowMs: NOW, notifyEnv: { USER_PRESENCE: presence.ns } },
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.name).toBe("寵物");
    expect(res.data.updated_at).toBe(NOW);

    const groups = await listCategoryGroups(env.DB, "u1");
    expect(groups).toEqual([{ id: res.data.id, name: "寵物" }]);

    expect(MCP_CREATE_CATEGORY_DIRTY_DOMAINS).toEqual(["categories"]);
    expect(presence.calls).toHaveLength(1);
    expect(presence.calls[0]?.body).toEqual(
      expect.objectContaining({ domains: ["categories"] }),
    );
  });

  it("validates blank, whitespace-only, and over-length names (allowing exact 60 chars)", async () => {
    const exactMaxName = "a".repeat(MAX_CATEGORY_NAME_LENGTH);
    const longName = "a".repeat(MAX_CATEGORY_NAME_LENGTH + 1);
    expect(
      (await createCategoryGroup(env.DB, "u1", "g1", { name: "" })).ok,
    ).toBe(false);
    expect(
      (await createCategoryGroup(env.DB, "u1", "g1", { name: "   " })).ok,
    ).toBe(false);
    expect(
      (await createCategoryGroup(env.DB, "u1", "g1", { name: longName })).ok,
    ).toBe(false);

    const groupRes = await createCategoryGroup(env.DB, "u1", "g1", {
      name: `  ${exactMaxName}  `,
    });
    expect(groupRes.ok).toBe(true);
    if (!groupRes.ok) return;
    expect(groupRes.data.name).toBe(exactMaxName);

    const catMaxRes = await createCategory(env.DB, "u1", "g1", {
      group_id: groupRes.data.id,
      name: `  ${exactMaxName}  `,
      type: "expense",
    });
    expect(catMaxRes.ok).toBe(true);
    if (catMaxRes.ok) expect(catMaxRes.data.name).toBe(exactMaxName);

    expect(
      (
        await createCategory(env.DB, "u1", "g1", {
          group_id: groupRes.data.id,
          name: "   ",
          type: "expense",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await createCategory(env.DB, "u1", "g1", {
          group_id: groupRes.data.id,
          name: longName,
          type: "expense",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await createCategory(env.DB, "u1", "g1", {
          group_id: groupRes.data.id,
          name: "咖啡",
          type: "transfer",
        })
      ).ok,
    ).toBe(false);
  });

  it("rejects case-insensitive duplicate group names per user (ignoring soft-deleted)", async () => {
    await env.DB.prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES ('u1', 'g-old', 'Deleted', ?, 1),
              ('u2', 'g-u2', 'Pets', ?, 0)`,
    )
      .bind(NOW, NOW)
      .run();

    // Same name as soft-deleted or other user's group is allowed
    const first = await createCategoryGroup(env.DB, "u1", "g1", {
      name: "Pets",
    });
    expect(first.ok).toBe(true);

    const dup = await createCategoryGroup(env.DB, "u1", "g1", {
      name: "  pets  ",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("conflict");
  });

  it("creates category in active group, allows transaction creation, and rejects missing/other-user/deleted group", async () => {
    await env.DB.prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES ('u1', 'g-pet', '寵物', ?, 0),
              ('u1', 'g-del', '已刪', ?, 1),
              ('u2', 'g-u2', '他人的', ?, 0)`,
    )
      .bind(NOW, NOW, NOW)
      .run();

    for (const badGroup of ["g-missing", "g-del", "g-u2"]) {
      const bad = await createCategory(env.DB, "u1", "g1", {
        group_id: badGroup,
        name: "飼料",
        type: "expense",
      });
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.code).toBe("not_found");
    }

    const presence = makeFakePresence();
    const created = await createCategory(
      env.DB,
      "u1",
      "g1",
      { group_id: "g-pet", name: "  飼料  ", type: "expense" },
      { nowMs: NOW, notifyEnv: { USER_PRESENCE: presence.ns } },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data).toMatchObject({
      group_id: "g-pet",
      group_name: "寵物",
      name: "飼料",
      type: "expense",
      updated_at: NOW,
    });
    expect(presence.calls).toHaveLength(1);
    expect(presence.calls[0]?.body).toEqual(
      expect.objectContaining({ domains: ["categories"] }),
    );

    const tx = await createPersonalTransaction(
      env.DB,
      "u1",
      "g1",
      {
        date: TODAY,
        amount: 350,
        source_funding_id: "cash",
        category_id: created.data.id,
        description: "買飼料",
      },
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(tx.ok).toBe(true);
  });

  it("enforces duplicate category name per (user_id, group_id, type) case-insensitively", async () => {
    await env.DB.prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES ('u1', 'g-a', '群組A', ?, 0),
              ('u1', 'g-b', '群組B', ?, 0)`,
    )
      .bind(NOW, NOW)
      .run();

    const first = await createCategory(env.DB, "u1", "g1", {
      group_id: "g-a",
      name: "Coffee",
      type: "expense",
    });
    expect(first.ok).toBe(true);

    const dup = await createCategory(env.DB, "u1", "g1", {
      group_id: "g-a",
      name: "  coffee  ",
      type: "expense",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("conflict");

    // Same name, different type -> allowed
    const diffType = await createCategory(env.DB, "u1", "g1", {
      group_id: "g-a",
      name: "Coffee",
      type: "income",
    });
    expect(diffType.ok).toBe(true);

    // Same name, different group -> allowed
    const diffGroup = await createCategory(env.DB, "u1", "g1", {
      group_id: "g-b",
      name: "Coffee",
      type: "expense",
    });
    expect(diffGroup.ok).toBe(true);
  });

  it("supports namespaced idempotency replay and conflict detection across tools", async () => {
    const g1 = await createCategoryGroup(
      env.DB,
      "u1",
      "g1",
      { name: "寵物", idempotency_key: "k1" },
      { nowMs: NOW },
    );
    expect(g1.ok).toBe(true);
    if (!g1.ok) return;

    // Replay same key & payload returns original row
    const gReplay = await createCategoryGroup(
      env.DB,
      "u1",
      "g1",
      { name: "  寵物  ", idempotency_key: "k1" },
      { nowMs: NOW + 10 },
    );
    expect(gReplay.ok).toBe(true);
    if (gReplay.ok) expect(gReplay.data.id).toBe(g1.data.id);

    // Same key, different payload -> conflict
    const gConflict = await createCategoryGroup(
      env.DB,
      "u1",
      "g1",
      { name: "旅遊", idempotency_key: "k1" },
      { nowMs: NOW + 20 },
    );
    expect(gConflict.ok).toBe(false);
    if (!gConflict.ok) expect(gConflict.code).toBe("conflict");

    // Same raw idempotency key "k1" for createCategory does NOT collide with createCategoryGroup
    const c1 = await createCategory(
      env.DB,
      "u1",
      "g1",
      {
        group_id: g1.data.id,
        name: "飼料",
        type: "expense",
        idempotency_key: "k1",
      },
      { nowMs: NOW + 30 },
    );
    expect(c1.ok).toBe(true);
    if (!c1.ok) return;

    const cReplay = await createCategory(
      env.DB,
      "u1",
      "g1",
      {
        group_id: g1.data.id,
        name: "飼料",
        type: "expense",
        idempotency_key: "k1",
      },
      { nowMs: NOW + 40 },
    );
    expect(cReplay.ok).toBe(true);
    if (cReplay.ok) expect(cReplay.data.id).toBe(c1.data.id);

    const cConflict = await createCategory(
      env.DB,
      "u1",
      "g1",
      {
        group_id: g1.data.id,
        name: "玩具",
        type: "expense",
        idempotency_key: "k1",
      },
      { nowMs: NOW + 50 },
    );
    expect(cConflict.ok).toBe(false);
    if (!cConflict.ok) expect(cConflict.code).toBe("conflict");

    // Soft-deleting a created group or category causes idempotency replay to return conflict
    await env.DB.prepare(
      `UPDATE categories SET is_deleted = 1 WHERE user_id = 'u1' AND id = ?`,
    )
      .bind(c1.data.id)
      .run();
    const cAfterDelete = await createCategory(
      env.DB,
      "u1",
      "g1",
      {
        group_id: g1.data.id,
        name: "飼料",
        type: "expense",
        idempotency_key: "k1",
      },
      { nowMs: NOW + 60 },
    );
    expect(cAfterDelete.ok).toBe(false);
    if (!cAfterDelete.ok) expect(cAfterDelete.code).toBe("conflict");

    await env.DB.prepare(
      `UPDATE category_groups SET is_deleted = 1 WHERE user_id = 'u1' AND id = ?`,
    )
      .bind(g1.data.id)
      .run();
    const gAfterDelete = await createCategoryGroup(
      env.DB,
      "u1",
      "g1",
      { name: "寵物", idempotency_key: "k1" },
      { nowMs: NOW + 70 },
    );
    expect(gAfterDelete.ok).toBe(false);
    if (!gAfterDelete.ok) expect(gAfterDelete.code).toBe("conflict");
  });
});
