import { describe, expect, it } from "vitest";
import {
  filterChangesByScope,
  LEDGER_CHANGE_KEYS,
  PERSONAL_CHANGE_KEYS,
  parseSyncScope,
} from "#fn/syncScope";

describe("syncScope (workers)", () => {
  it("parseSyncScope defaults to all", () => {
    expect(parseSyncScope(undefined)).toBe("all");
    expect(parseSyncScope("ledgers")).toBe("ledgers");
  });

  it("filterChangesByScope strips the other domain", () => {
    const changes = {
      fundingLocations: [{ id: "f1" }],
      ledgers: [{ id: "L1" }],
      ledgerExpenses: [{ id: "e1" }],
    };
    expect(filterChangesByScope(changes, "personal")).toEqual({
      fundingLocations: [{ id: "f1" }],
    });
    expect(filterChangesByScope(changes, "ledgers")).toEqual({
      ledgers: [{ id: "L1" }],
      ledgerExpenses: [{ id: "e1" }],
    });
    expect(filterChangesByScope(changes, "all")).toEqual(changes);
  });

  it("personal strips all LEDGER_CHANGE_KEYS", () => {
    const changes: Record<string, unknown> = { banks: [{ id: "b1" }] };
    for (const k of LEDGER_CHANGE_KEYS) changes[k] = [{ id: k }];
    const next = filterChangesByScope(changes, "personal");
    expect(next).toEqual({ banks: [{ id: "b1" }] });
  });

  it("ledgers strips all PERSONAL_CHANGE_KEYS", () => {
    const changes: Record<string, unknown> = {
      portfolioBooks: [{ id: "B1" }],
    };
    for (const k of PERSONAL_CHANGE_KEYS) changes[k] = [{ id: k }];
    const next = filterChangesByScope(changes, "ledgers");
    expect(next).toEqual({ portfolioBooks: [{ id: "B1" }] });
  });

  it("does not treat bankStatementProfiles as a personal change key", () => {
    const changes = {
      fundingLocations: [{ id: "f1" }],
      bankStatementProfiles: [{ id: "p1" }],
      ledgers: [{ id: "L1" }],
    };
    expect(filterChangesByScope(changes, "ledgers")).toEqual({
      bankStatementProfiles: [{ id: "p1" }],
      ledgers: [{ id: "L1" }],
    });
  });
});
