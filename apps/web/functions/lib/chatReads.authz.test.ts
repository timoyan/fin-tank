/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import type { InternalPrincipal, OAuthGrantPrincipal } from "#fn/authz";
import { SCOPE_FINANCE_READ } from "#fn/oauth/scopes";
import { runChatRead } from "./chatReads";

describe("runChatRead authz enforcement", () => {
  const db = {} as D1Database;

  it("denies internal principals before accessing D1", async () => {
    const internal: InternalPrincipal = { kind: "internal", source: "cron" };
    expect(await runChatRead(db, "u1", "get_month_stats", {}, internal)).toBe(
      "無權限讀取",
    );
    expect(
      await runChatRead(db, "u1", "get_portfolio_holdings", {}, internal),
    ).toBe("無權限讀取");
    expect(
      await runChatRead(db, "u1", "get_ledger_settlement", {}, internal),
    ).toBe("無權限讀取");
  });

  it("denies oauth_grant principals on non-delegable portfolio reads and missing scopes", async () => {
    const readGrant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "u1",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_READ],
      resource: null,
    };
    // portfolio.read is never delegable to OAuth in Slice 1
    expect(
      await runChatRead(db, "u1", "get_portfolio_holdings", {}, readGrant),
    ).toBe("無權限讀取");
    // ledger.read requires finance:ledgers:read
    expect(
      await runChatRead(db, "u1", "get_ledger_expenses", {}, readGrant),
    ).toBe("無權限讀取");
  });

  it("denies cross-user personal reads", async () => {
    const otherGrant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "u2",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_READ],
      resource: null,
    };
    expect(await runChatRead(db, "u1", "get_balances", {}, otherGrant)).toBe(
      "無權限讀取",
    );
  });
});
