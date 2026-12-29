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
import { confirmOwnedDraft, patchOwnedDraft } from "./confirm";
import { proposeFinanceEvent } from "./propose";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Share",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  return body.user.id;
}

async function seedLedger(
  db: D1Database,
  ownerId: string,
  memberId: string,
  role: "editor" | "viewer",
  flags: { status?: string; sharing_paused?: number } = {},
) {
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO ledgers
           (user_id, id, name, start_date, status, sharing_paused, updated_at, is_deleted)
         VALUES (?, 'led1', '聚餐帳', '2026-12-01', ?, ?, ?, 0)`,
      )
      .bind(ownerId, flags.status ?? "open", flags.sharing_paused ?? 0, now),
    db
      .prepare(
        `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
         VALUES ('led1', ?, 'owner', ?)`,
      )
      .bind(ownerId, now),
    db
      .prepare(
        `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
         VALUES ('led1', ?, ?, ?)`,
      )
      .bind(memberId, role, now),
    db
      .prepare(
        `INSERT INTO ledger_categories (user_id, id, ledger_id, name, updated_at, is_deleted)
         VALUES (?, 'lcat1', 'led1', '餐飲', ?, 0)`,
      )
      .bind(ownerId, now),
  ]);
}

describe("confirm shared ledger drafts", () => {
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

  it("lets an editor write and rejects a viewer", async () => {
    const ownerId = await registerUser(env, "share-owner@example.com");
    const editorId = await registerUser(env, "share-editor@example.com");
    const viewerId = await registerUser(env, "share-viewer@example.com");
    await seedLedger(env.DB, ownerId, editorId, "editor");
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('led1', ?, 'viewer', ?)`,
    )
      .bind(viewerId, Date.now())
      .run();

    const editorDraft = await proposeFinanceEvent(env.DB, editorId, {
      kind: "ledger_expense",
      amount: 800,
      ledger: "聚餐帳",
      category: "餐飲",
      description: "晚餐",
    });
    expect(editorDraft.ok).toBe(true);
    if (!editorDraft.ok) return;
    const editorConfirm = await confirmOwnedDraft(
      env,
      editorId,
      editorDraft.draft.id,
    );
    expect(editorConfirm.status).toBe(200);

    const viewerDraft = await proposeFinanceEvent(env.DB, viewerId, {
      kind: "ledger_expense",
      amount: 800,
      ledger: "聚餐帳",
      category: "餐飲",
    });
    expect(viewerDraft.ok).toBe(true);
    if (!viewerDraft.ok) return;
    const viewerConfirm = await confirmOwnedDraft(
      env,
      viewerId,
      viewerDraft.draft.id,
    );
    expect(viewerConfirm.status).toBe(403);

    const personal = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?",
    )
      .bind(editorId)
      .first<{ n: number }>();
    expect(Number(personal?.n || 0)).toBe(0);
  });

  it("rejects non-owner writes while paused, and rejects closed ledgers", async () => {
    const ownerId = await registerUser(env, "share-pause-owner@example.com");
    const editorId = await registerUser(env, "share-pause-editor@example.com");
    await seedLedger(env.DB, ownerId, editorId, "editor", {
      sharing_paused: 1,
    });
    const paused = await proposeFinanceEvent(env.DB, editorId, {
      kind: "ledger_expense",
      amount: 100,
      ledger: "聚餐帳",
      category: "餐飲",
    });
    expect(paused.ok).toBe(true);
    if (!paused.ok) return;
    const pausedConfirm = await confirmOwnedDraft(
      env,
      editorId,
      paused.draft.id,
    );
    expect(pausedConfirm.status).toBe(403);

    await env.DB.prepare(
      `UPDATE ledgers SET sharing_paused = 0, status = 'closed' WHERE id = 'led1'`,
    ).run();
    const closed = await proposeFinanceEvent(env.DB, ownerId, {
      kind: "ledger_expense",
      amount: 100,
      ledger: "聚餐帳",
      category: "餐飲",
    });
    expect(closed.ok).toBe(true);
    if (!closed.ok) return;
    const closedConfirm = await confirmOwnedDraft(
      env,
      ownerId,
      closed.draft.id,
    );
    expect(closedConfirm.status).toBe(403);
  });

  it("accepts a ledger category id on PATCH and rejects a foreign one", async () => {
    const ownerId = await registerUser(env, "share-patch-cat@example.com");
    const editorId = await registerUser(env, "share-patch-editor@example.com");
    await seedLedger(env.DB, ownerId, editorId, "editor");
    await env.DB.prepare(
      `INSERT INTO ledger_categories (user_id, id, ledger_id, name, updated_at, is_deleted)
       VALUES (?, 'lcat2', 'led1', '交通', ?, 0)`,
    )
      .bind(ownerId, Date.now())
      .run();
    const proposed = await proposeFinanceEvent(env.DB, editorId, {
      kind: "ledger_expense",
      amount: 80,
      ledger: "聚餐帳",
      category: "餐飲",
    });
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    const patched = await patchOwnedDraft(env.DB, editorId, proposed.draft.id, {
      category_id: "lcat2",
    });
    expect(patched.status).toBe(200);
    const body = (await patched.json()) as {
      draft: { fields: { category_id?: string } };
    };
    expect(body.draft.fields.category_id).toBe("lcat2");
    const rejected = await patchOwnedDraft(
      env.DB,
      editorId,
      proposed.draft.id,
      {
        category_id: "not-this-ledger",
      },
    );
    expect(rejected.status).toBe(400);
  });
});
