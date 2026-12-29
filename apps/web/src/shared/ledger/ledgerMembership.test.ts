import { describe, expect, it } from "vitest";
import {
  canEditLedger,
  canManageLedger,
  isMultiMemberLedger,
  isMultiPartyLedger,
  ledgerPartiesFor,
  myLedgerRole,
  splitPartyIdSet,
} from "@/shared/ledger/ledgerMembership";
import type {
  LedgerMember,
  LedgerParticipant,
} from "@/shared/model/finance/types";

const members: LedgerMember[] = [
  {
    ledger_id: "t1",
    user_id: "u-owner",
    role: "owner",
    nickname: "甲",
    updated_at: 1,
  },
  {
    ledger_id: "t1",
    user_id: "u-ed",
    role: "editor",
    nickname: "乙",
    updated_at: 1,
  },
  {
    ledger_id: "t1",
    user_id: "u-view",
    role: "viewer",
    nickname: "丙",
    updated_at: 1,
  },
];

const participants: LedgerParticipant[] = [
  {
    ledger_id: "t1",
    id: "lp_guest1",
    display_name: "訪客丁",
    linked_user_id: null,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    ledger_id: "t1",
    id: "lp_gone",
    display_name: "已刪",
    linked_user_id: null,
    updated_at: 1,
    is_deleted: 1,
  },
];

describe("ledgerMembership", () => {
  it("detects multi-member ledgers", () => {
    expect(isMultiMemberLedger(members, "t1")).toBe(true);
    expect(isMultiMemberLedger([], "t1")).toBe(false);
  });

  it("builds parties as members ∪ active participants", () => {
    const parties = ledgerPartiesFor(members, participants, "t1");
    expect(parties.map((p) => p.id)).toEqual([
      "u-owner",
      "u-ed",
      "u-view",
      "lp_guest1",
    ]);
    expect(parties.find((p) => p.id === "lp_guest1")?.kind).toBe("participant");
    expect(isMultiPartyLedger([members[0]], participants, "t1")).toBe(true);
    expect(isMultiPartyLedger([members[0]], [], "t1")).toBe(false);
    expect(splitPartyIdSet(members, participants, "t1").has("lp_guest1")).toBe(
      true,
    );
    expect(splitPartyIdSet(members, participants, "t1").has("lp_gone")).toBe(
      false,
    );
  });

  it("resolves roles and permissions", () => {
    expect(myLedgerRole(members, "t1", "u-ed")).toBe("editor");
    expect(canEditLedger(members, "t1", "u-ed")).toBe(true);
    expect(canEditLedger(members, "t1", "u-view")).toBe(false);
    expect(canManageLedger(members, "t1", "u-owner")).toBe(true);
    expect(canManageLedger(members, "t1", "u-ed")).toBe(false);
  });

  it("blocks editors when sharing is paused", () => {
    expect(canEditLedger(members, "t1", "u-owner", "u-owner", 1)).toBe(true);
    expect(canEditLedger(members, "t1", "u-ed", "u-owner", 1)).toBe(false);
    expect(canEditLedger(members, "t1", "u-view", "u-owner", 1)).toBe(false);
    expect(canEditLedger(members, "t1", "u-ed", "u-owner", 0)).toBe(true);
  });

  it("blocks everyone when ledger is closed", () => {
    expect(
      canEditLedger(members, "t1", "u-owner", "u-owner", 0, "closed"),
    ).toBe(false);
    expect(canEditLedger(members, "t1", "u-ed", "u-owner", 0, "closed")).toBe(
      false,
    );
    expect(
      canEditLedger(members, "t1", "u-owner", "u-owner", 0, "settled"),
    ).toBe(false);
    expect(canManageLedger(members, "t1", "u-owner")).toBe(true);
  });

  it("treats empty members as solo owner edit", () => {
    expect(canEditLedger([], "solo", "anyone")).toBe(true);
    expect(canManageLedger([], "solo", "anyone")).toBe(true);
  });
});
