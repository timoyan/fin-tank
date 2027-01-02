/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { listSchedules } from "#fn/mcp/scheduleReads";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";

const NOW = 1_700_000_000_000;
const UID = "u_sched";

async function insertSchedule(
  db: D1Database,
  row: {
    id: string;
    name: string;
    source_funding_id: string;
    dest_funding_id?: string | null;
    is_paused?: number;
    is_deleted?: number;
  },
) {
  await db
    .prepare(
      `INSERT INTO schedules (
        user_id, id, name, kind, amount, category_id, source_funding_id, dest_funding_id, currency,
        frequency, interval, interval_years, interval_months, interval_weeks, interval_days,
        day_of_month, weekday, month_of_year, start_date, end_date, timezone,
        instrument_id, rule_model, is_paused, legacy_status, updated_at, is_deleted
      ) VALUES (?, ?, ?, 'cash', 100, ?, ?, ?, 'TWD', 'monthly', 1, 0, 0, 0, 0, 1, NULL, NULL, '2026-01-01', NULL, 'Asia/Taipei', NULL, 'v2', ?, NULL, ?, ?)`,
    )
    .bind(
      UID,
      row.id,
      row.name,
      "cat1",
      row.source_funding_id,
      row.dest_funding_id ?? null,
      row.is_paused ?? 0,
      NOW,
      row.is_deleted ?? 0,
    )
    .run();
}

describe("mcp/scheduleReads listSchedules", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });
  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES (?, ?, ?, 1, ?)",
    )
      .bind(UID, "s@t.example", "S", NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO funding_locations (user_id, id, name, kind, currency, balance, can_pay, updated_at, is_deleted)
       VALUES (?, 'f_a', 'A', 'cash', 'TWD', 1, 1, ?, 0), (?, 'f_b', 'B', 'cash', 'TWD', 1, 1, ?, 0)`,
    )
      .bind(UID, NOW, UID, NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO categories (user_id, id, name, type, group_id, updated_at, is_deleted)
       VALUES (?, 'cat1', '房租', 'expense', 'g1', ?, 0)`,
    )
      .bind(UID, NOW)
      .run();
    await insertSchedule(env.DB, {
      id: "s_active",
      name: "房租",
      source_funding_id: "f_a",
    });
    await insertSchedule(env.DB, {
      id: "s_paused",
      name: "保費",
      source_funding_id: "f_a",
      is_paused: 1,
    });
    await insertSchedule(env.DB, {
      id: "s_deleted",
      name: "舊規則",
      source_funding_id: "f_a",
      is_deleted: 1,
    });
    await insertSchedule(env.DB, {
      id: "s_xfer",
      name: "轉帳",
      source_funding_id: "f_a",
      dest_funding_id: "f_b",
    });
  });

  it("returns only active schedules by default", async () => {
    const res = await listSchedules(env.DB, UID);
    expect(res.schedules.map((s) => s.id).sort()).toEqual([
      "s_active",
      "s_xfer",
    ]);
    expect(res.enabled_count).toBe(2);
    expect(res.truncated).toBe(false);
  });

  it("includes disabled schedules when includeDisabled is true", async () => {
    const res = await listSchedules(env.DB, UID, { includeDisabled: true });
    expect(res.schedules.map((s) => s.id).sort()).toEqual([
      "s_active",
      "s_paused",
      "s_xfer",
    ]);
  });

  it("filters by allowedFundingIds including transfer dest", async () => {
    const both = await listSchedules(env.DB, UID, {
      allowedFundingIds: ["f_a", "f_b"],
    });
    expect(both.schedules.map((s) => s.id)).toContain("s_xfer");

    const aOnly = await listSchedules(env.DB, UID, {
      allowedFundingIds: ["f_a"],
    });
    expect(aOnly.schedules.map((s) => s.id)).not.toContain("s_xfer");

    const empty = await listSchedules(env.DB, UID, {
      allowedFundingIds: [],
    });
    expect(empty.schedules).toEqual([]);
  });

  it("truncates at 100 schedules", async () => {
    for (let i = 0; i < 101; i++) {
      await insertSchedule(env.DB, {
        id: `s_bulk_${i}`,
        name: `n${i}`,
        source_funding_id: "f_a",
      });
    }
    const res = await listSchedules(env.DB, UID);
    expect(res.count).toBe(100);
    expect(res.truncated).toBe(true);
  });
});
