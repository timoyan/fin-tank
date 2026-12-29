import { describe, expect, it } from "vitest";
import { memberCompositeId, mergeMemberRosterRows } from "./memberRosterMerge";

type Row = {
  ledger_id: string;
  user_id: string;
  updated_at: number;
  role: string;
};

const keyOf = (r: Row) => memberCompositeId(r.ledger_id, r.user_id);

describe("mergeMemberRosterRows", () => {
  it("returns store when server has not succeeded", () => {
    const store: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 1, role: "owner" },
    ];
    expect(mergeMemberRosterRows([], store, keyOf, false)).toEqual(store);
  });

  it("empty successful server clears store-only rows", () => {
    const store: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 1, role: "owner" },
    ];
    expect(mergeMemberRosterRows([], store, keyOf, true)).toEqual([]);
  });

  it("overlays newer store row on matching key", () => {
    const server: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 10, role: "viewer" },
    ];
    const store: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 20, role: "editor" },
    ];
    expect(mergeMemberRosterRows(server, store, keyOf, true)).toEqual([
      { ledger_id: "L1", user_id: "u1", updated_at: 20, role: "editor" },
    ]);
  });

  it("keeps server when store is older", () => {
    const server: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 30, role: "owner" },
    ];
    const store: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 10, role: "editor" },
    ];
    expect(mergeMemberRosterRows(server, store, keyOf, true)).toEqual(server);
  });

  it("drops store-only user after successful server list", () => {
    const server: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 10, role: "owner" },
    ];
    const store: Row[] = [
      { ledger_id: "L1", user_id: "u1", updated_at: 10, role: "owner" },
      { ledger_id: "L1", user_id: "u2", updated_at: 99, role: "editor" },
    ];
    expect(mergeMemberRosterRows(server, store, keyOf, true)).toEqual(server);
  });
});
