/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import {
  normalizeResourceConstraints,
  parseResourceConstraints,
  serializeResourceConstraints,
  validateResourceConstraintsForUser,
} from "./constraints";

const NOW = 1_700_000_000_000;

describe("oauth/constraints", () => {
  it("normalizes null/undefined/empty object to null (unrestricted)", () => {
    expect(normalizeResourceConstraints(null)).toEqual({
      ok: true,
      value: null,
    });
    expect(normalizeResourceConstraints(undefined)).toEqual({
      ok: true,
      value: null,
    });
    expect(normalizeResourceConstraints({})).toEqual({ ok: true, value: null });
  });

  it("preserves explicit empty arrays (zero resources permitted)", () => {
    expect(normalizeResourceConstraints({ ledgerIds: [] })).toEqual({
      ok: true,
      value: { ledgerIds: [] },
    });
    expect(
      normalizeResourceConstraints({ fundingIds: [], ledgerIds: ["l1"] }),
    ).toEqual({
      ok: true,
      value: { fundingIds: [], ledgerIds: ["l1"] },
    });
    expect(normalizeResourceConstraints({ portfolioBookIds: [] })).toEqual({
      ok: true,
      value: { portfolioBookIds: [] },
    });
  });

  it("trims and deduplicates IDs and rejects unknown keys or non-strings", () => {
    expect(
      normalizeResourceConstraints({
        fundingIds: [" f1 ", "f1", "f2"],
        ledgerIds: ["l1", " l1 "],
      }),
    ).toEqual({
      ok: true,
      value: { fundingIds: ["f1", "f2"], ledgerIds: ["l1"] },
    });

    expect(
      normalizeResourceConstraints({
        fundingIds: ["f1"],
        portfolioBookIds: ["pb1"],
      }),
    ).toEqual({
      ok: true,
      value: { fundingIds: ["f1"], portfolioBookIds: ["pb1"] },
    });

    expect(normalizeResourceConstraints({ extra: ["x"] }).ok).toBe(false);
    expect(normalizeResourceConstraints({ fundingIds: [""] }).ok).toBe(false);
    expect(normalizeResourceConstraints({ ledgerIds: [123] }).ok).toBe(false);
    expect(normalizeResourceConstraints("bad").ok).toBe(false);
    expect(normalizeResourceConstraints([]).ok).toBe(false);
  });

  it("round-trips serialize and parse", () => {
    const serialized = serializeResourceConstraints({
      fundingIds: ["f1"],
      ledgerIds: ["l1"],
    });
    expect(serialized).toBe(
      JSON.stringify({ ledgerIds: ["l1"], fundingIds: ["f1"] }),
    );
    expect(parseResourceConstraints(serialized)).toEqual({
      ledgerIds: ["l1"],
      fundingIds: ["f1"],
    });
    expect(parseResourceConstraints(null)).toBeNull();
    expect(parseResourceConstraints("{bad")).toBeNull();
  });

  describe("validateResourceConstraintsForUser (D1)", () => {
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
        .bind("u_alice", "alice@t.example", "Alice", NOW)
        .run();
      await env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES (?, ?, ?, 1, ?)",
      )
        .bind("u_bob", "bob@t.example", "Bob", NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO funding_locations (user_id, id, name, kind, currency, balance, can_pay, updated_at, is_deleted)
         VALUES ('u_alice', 'f_alice', '現金', 'cash', 'TWD', 1000, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO funding_locations (user_id, id, name, kind, currency, balance, can_pay, updated_at, is_deleted)
         VALUES ('u_bob', 'f_bob', 'Bob 現金', 'cash', 'TWD', 500, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
         VALUES ('u_alice', 'l_alice', '東京', '2026-01-01', 'open', 0, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO ledgers (user_id, id, name, start_date, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
         VALUES ('u_bob', 'l_bob', '大阪', '2026-01-01', 'open', 0, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
         VALUES ('l_bob', 'u_alice', 'editor', ?)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
         VALUES ('u_alice', 'pb_alice', '家庭簿', 'TWD', 'open', 0, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
         VALUES ('u_bob', 'pb_bob', 'Bob 簿', 'TWD', 'open', 0, 1, ?, 0)`,
      )
        .bind(NOW)
        .run();
      await env.DB.prepare(
        `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
         VALUES ('pb_bob', 'u_alice', 'editor', ?)`,
      )
        .bind(NOW)
        .run();
    });

    it("accepts owned tanks and member/owned shared ledgers", async () => {
      const res = await validateResourceConstraintsForUser(env.DB, "u_alice", {
        fundingIds: ["f_alice"],
        ledgerIds: ["l_alice", "l_bob"],
      });
      expect(res).toEqual({
        ok: true,
        value: { fundingIds: ["f_alice"], ledgerIds: ["l_alice", "l_bob"] },
      });
    });

    it("accepts owned and member portfolio books and preserves empty portfolioBookIds", async () => {
      const res = await validateResourceConstraintsForUser(env.DB, "u_alice", {
        portfolioBookIds: ["pb_alice", "pb_bob"],
      });
      expect(res).toEqual({
        ok: true,
        value: { portfolioBookIds: ["pb_alice", "pb_bob"] },
      });
      const empty = await validateResourceConstraintsForUser(
        env.DB,
        "u_alice",
        { portfolioBookIds: [] },
      );
      expect(empty).toEqual({ ok: true, value: { portfolioBookIds: [] } });
    });

    it("rejects foreign tanks and inaccessible ledgers", async () => {
      const badFunding = await validateResourceConstraintsForUser(
        env.DB,
        "u_alice",
        { fundingIds: ["f_bob"] },
      );
      expect(badFunding.ok).toBe(false);

      const badLedger = await validateResourceConstraintsForUser(
        env.DB,
        "u_bob",
        { ledgerIds: ["l_alice"] },
      );
      expect(badLedger.ok).toBe(false);

      const badBook = await validateResourceConstraintsForUser(
        env.DB,
        "u_bob",
        {
          portfolioBookIds: ["pb_alice"],
        },
      );
      expect(badBook.ok).toBe(false);
    });
  });
});
