import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  INVITE_ACCEPT_MAX_PER_HOUR,
  INVITE_CREATE_MAX_PER_HOUR,
  inviteAcceptAllowed,
  inviteCreateAllowed,
  inviteTableForKind,
} from "./rateLimit";

function mockDb(counts: Record<string, number>): D1Database {
  return {
    prepare(sql: string) {
      return {
        bind() {
          return {
            first: async () => {
              const table = sql.includes("portfolio_invites")
                ? "portfolio_invites"
                : "ledger_invites";
              return { c: counts[table] ?? 0 };
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

describe("invite rate limits are per kind table", () => {
  it("maps kind to that kind's invites table", () => {
    expect(inviteTableForKind("ledger")).toBe("ledger_invites");
    expect(inviteTableForKind("portfolio")).toBe("portfolio_invites");
  });

  it("ledger create full does not block portfolio create", async () => {
    const db = mockDb({
      ledger_invites: INVITE_CREATE_MAX_PER_HOUR,
      portfolio_invites: 0,
    });
    expect(await inviteCreateAllowed(db, "u1", "ledger")).toBe(false);
    expect(await inviteCreateAllowed(db, "u1", "portfolio")).toBe(true);
  });

  it("portfolio create full does not block ledger create", async () => {
    const db = mockDb({
      ledger_invites: 0,
      portfolio_invites: INVITE_CREATE_MAX_PER_HOUR,
    });
    expect(await inviteCreateAllowed(db, "u1", "ledger")).toBe(true);
    expect(await inviteCreateAllowed(db, "u1", "portfolio")).toBe(false);
  });

  it("ledger accept full does not block portfolio accept", async () => {
    const db = mockDb({
      ledger_invites: INVITE_ACCEPT_MAX_PER_HOUR,
      portfolio_invites: 0,
    });
    expect(await inviteAcceptAllowed(db, "u1", "ledger")).toBe(false);
    expect(await inviteAcceptAllowed(db, "u1", "portfolio")).toBe(true);
  });
});
