import { describe, expect, it } from "vitest";
import {
  LEDGER_CHANGE_KEYS as BeLedgerKeys,
  PERSONAL_CHANGE_KEYS as BePersonalKeys,
  filterChangesByScope,
} from "#fn/syncScope";
import {
  LEDGER_CHANGE_KEYS,
  PERSONAL_CHANGE_KEYS,
} from "@/shared/sync/syncScope";

describe("syncScope change-key parity (functions ↔ src)", () => {
  it("PERSONAL_CHANGE_KEYS match", () => {
    expect([...PERSONAL_CHANGE_KEYS]).toEqual([...BePersonalKeys]);
  });

  it("LEDGER_CHANGE_KEYS match", () => {
    expect([...LEDGER_CHANGE_KEYS]).toEqual([...BeLedgerKeys]);
  });

  it("members／participants are not push change keys", () => {
    for (const k of [
      "ledgerMembers",
      "ledgerParticipants",
      "portfolioMembers",
      "portfolioParticipants",
      "ledgerInvites",
    ]) {
      expect(PERSONAL_CHANGE_KEYS).not.toContain(k);
      expect(LEDGER_CHANGE_KEYS).not.toContain(k);
    }
  });
});

describe("filterChangesByScope (via #fn canonical)", () => {
  it("personal strips every LEDGER_CHANGE_KEYS entry", () => {
    const changes: Record<string, unknown> = {
      fundingLocations: [{ id: "f1" }],
    };
    for (const k of LEDGER_CHANGE_KEYS) changes[k] = [{ id: k }];
    const next = filterChangesByScope(changes, "personal");
    expect(next).toEqual({ fundingLocations: [{ id: "f1" }] });
    for (const k of LEDGER_CHANGE_KEYS) expect(next).not.toHaveProperty(k);
  });

  it("ledgers strips every PERSONAL_CHANGE_KEYS entry", () => {
    const changes: Record<string, unknown> = {
      ledgers: [{ id: "L1" }],
    };
    for (const k of PERSONAL_CHANGE_KEYS) changes[k] = [{ id: k }];
    const next = filterChangesByScope(changes, "ledgers");
    expect(next).toEqual({ ledgers: [{ id: "L1" }] });
    for (const k of PERSONAL_CHANGE_KEYS) expect(next).not.toHaveProperty(k);
  });

  it("passes through non-catalog keys (server ignores members push)", () => {
    const changes = {
      ledgerMembers: [{ ledger_id: "L1", user_id: "u1" }],
      ledgers: [{ id: "L1" }],
    };
    expect(filterChangesByScope(changes, "personal")).toEqual({
      ledgerMembers: [{ ledger_id: "L1", user_id: "u1" }],
    });
  });
});
