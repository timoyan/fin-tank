/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { createPersonalTransaction } from "./createTransaction";
import {
  personalTxUpdateMcpPayload,
  updatePersonalTransaction,
} from "./updatePersonalTransaction";

const NOW = 1_700_000_100_000;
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
      `INSERT INTO funding_locations (
         user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted
       ) VALUES ('u1', 'cash', '現金', 'cash', NULL, 'TWD', 1000, NULL, 1, ?, 0)`,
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

describe("updatePersonalTransaction harness", () => {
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

  it("patches description and returns edit_path", async () => {
    const created = await createPersonalTransaction(
      env.DB,
      "u1",
      "g1",
      {
        date: "2026-11-10",
        amount: 80,
        source_funding_id: "cash",
        category_id: "food",
        description: "舊備註",
      },
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error("create failed");

    const updated = await updatePersonalTransaction(
      env.DB,
      "u1",
      {
        transaction_id: created.data.id,
        description: "新備註",
      },
      { todayYmd: TODAY, nowMs: NOW + 1 },
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) throw new Error("update failed");
    expect(updated.data.description).toBe("新備註");
    const payload = personalTxUpdateMcpPayload(updated.data);
    expect(payload.edit_path).toContain(created.data.id);
  });

  it("amount patch adjusts funding balance by the delta (expense)", async () => {
    const balance = async () =>
      (
        await env.DB.prepare(
          `SELECT balance FROM funding_locations WHERE user_id = 'u1' AND id = 'cash'`,
        ).first<{ balance: number }>()
      )?.balance;

    const created = await createPersonalTransaction(
      env.DB,
      "u1",
      "g1",
      {
        date: "2026-11-10",
        amount: 80,
        source_funding_id: "cash",
        category_id: "food",
      },
      { todayYmd: TODAY, nowMs: NOW },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error("create failed");
    expect(await balance()).toBe(920);

    const updated = await updatePersonalTransaction(
      env.DB,
      "u1",
      { transaction_id: created.data.id, amount: 30 },
      { todayYmd: TODAY, nowMs: NOW + 1 },
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) throw new Error("update failed");
    expect(updated.data.amount).toBe(-30);
    expect(await balance()).toBe(970);
  });
});
