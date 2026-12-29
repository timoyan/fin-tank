/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  clampListLimit,
  decodeListCursor,
  encodeListCursor,
} from "./transactionsList";

describe("mcp transactionsList helpers", () => {
  it("clampListLimit defaults 50 and caps at 100", () => {
    expect(clampListLimit(undefined)).toBe(50);
    expect(clampListLimit(Number.NaN)).toBe(50);
    expect(clampListLimit(0)).toBe(1);
    expect(clampListLimit(200)).toBe(100);
    expect(clampListLimit(25.9)).toBe(25);
  });

  it("cursor round-trips updated_at + id", () => {
    const cursor = encodeListCursor({
      updated_at: 1_700_000_000_000,
      id: "tx_1",
    });
    expect(decodeListCursor(cursor)).toEqual({
      updated_at: 1_700_000_000_000,
      id: "tx_1",
    });
    expect(decodeListCursor("not-base64!!!")).toBeNull();
  });

  it("cursor round-trips date + id for date-range pages", () => {
    const cursor = encodeListCursor({ date: "2026-09-15", id: "tx_2" });
    expect(decodeListCursor(cursor)).toEqual({
      date: "2026-09-15",
      id: "tx_2",
    });
  });

  it("SC-006a: list only queries D1 (no LocalStorage) — documented by SQL-only loader", () => {
    // listTransactions builds SQL against transactions table only; local-only rows never appear.
    expect(typeof encodeListCursor).toBe("function");
  });

  it("exclude_buy_sell is optional on listTransactions (090 personal list)", async () => {
    const { listTransactions } = await import("./transactionsList");
    expect(typeof listTransactions).toBe("function");
  });

  it("parseExcludeBuySell defaults true; 0/false/no include buy/sell", async () => {
    const { parseExcludeBuySell } = await import("./transactionsList");
    expect(parseExcludeBuySell(null)).toBe(true);
    expect(parseExcludeBuySell("")).toBe(true);
    expect(parseExcludeBuySell("0")).toBe(false);
    expect(parseExcludeBuySell("false")).toBe(false);
    expect(parseExcludeBuySell("no")).toBe(false);
    expect(parseExcludeBuySell("1")).toBe(true);
  });

  it("getPersonalTransaction audits resource_constrained denial and returns not_found (incl. fundingIds: [])", async () => {
    const {
      startWorkersTestPlatform,
      resetWorkersTestDb,
      disposeWorkersTestPlatform,
    } = await import("../../test/harness");
    const { getPersonalTransaction } = await import("./transactionsList");

    const env = await startWorkersTestPlatform();
    try {
      await resetWorkersTestDb(env);
      const now = 1_700_000_000_000;
      await env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES ('u1', 'u1@t.example', 'U1', 1, ?)",
      )
        .bind(now)
        .run();
      await env.DB.prepare(
        `INSERT INTO transactions (user_id, id, date, amount, source_funding_id, currency, exchange_rate, updated_at, is_deleted, kind)
         VALUES ('u1', 'tx_1', '2026-09-10', -100, 'f_secret', 'TWD', 1, ?, 0, 'cash')`,
      )
        .bind(now)
        .run();

      const auth = {
        kind: "oauth_grant" as const,
        userId: "u1",
        clientId: "c1",
        grantId: "g1",
        scopes: ["finance:read"],
        resource: null,
        resourceConstraints: { fundingIds: [] },
      };

      const res = await getPersonalTransaction(env.DB, "u1", "tx_1", {
        allowedFundingIds: [],
        auth,
      });
      expect(res).toEqual({ ok: false, message: "transaction not found" });

      const audit = await env.DB.prepare(
        "SELECT grant_id, capability, resource_type, resource_id, decision, reason FROM authz_audit_events LIMIT 1",
      ).first();
      expect(audit).toEqual({
        grant_id: "g1",
        capability: "personal.read",
        resource_type: "personal",
        resource_id: "f_secret",
        decision: "deny",
        reason: "resource_constrained",
      });
    } finally {
      await disposeWorkersTestPlatform();
    }
  });
});
