import { describe, expect, it } from "vitest";
import {
  getSortKeyForTable,
  parseSyncCursor,
  type SyncCursorV2,
  serializeSyncCursor,
} from "./cursor";

describe("syncPull/cursor v2 parsing and serialization", () => {
  it("parses valid v2 JSON cursor", () => {
    const cursor: SyncCursorV2 = {
      v: 2,
      i: 3,
      u: 1710000000000,
      id: "tx_abc123",
    };
    const serialized = serializeSyncCursor(cursor);
    const parsed = parseSyncCursor(serialized);
    expect(parsed).toEqual(cursor);
  });

  it("parses raw JSON string without URL encoding", () => {
    const raw = JSON.stringify({
      v: 2,
      i: 0,
      u: 123456,
      id: "row_1",
    });
    const parsed = parseSyncCursor(raw);
    expect(parsed).toEqual({
      v: 2,
      i: 0,
      u: 123456,
      id: "row_1",
    });
  });

  it("rejects v1 cursor 'N:M' format as unrecognized (returns null)", () => {
    expect(parseSyncCursor("0:1000")).toBeNull();
    expect(parseSyncCursor("2:500")).toBeNull();
  });

  it("rejects empty, null, undefined, or malformed strings", () => {
    expect(parseSyncCursor(null)).toBeNull();
    expect(parseSyncCursor(undefined)).toBeNull();
    expect(parseSyncCursor("")).toBeNull();
    expect(parseSyncCursor("   ")).toBeNull();
    expect(parseSyncCursor("not-a-json")).toBeNull();
  });

  it("rejects invalid cursor payload structures", () => {
    expect(
      parseSyncCursor(JSON.stringify({ v: 1, i: 0, u: 0, id: "1" })),
    ).toBeNull();
    expect(
      parseSyncCursor(JSON.stringify({ v: 2, i: -1, u: 0, id: "1" })),
    ).toBeNull();
    expect(
      parseSyncCursor(JSON.stringify({ v: 2, i: "0", u: 0, id: "1" })),
    ).toBeNull();
    expect(
      parseSyncCursor(JSON.stringify({ v: 2, i: 0, u: "abc", id: "1" })),
    ).toBeNull();
    expect(
      parseSyncCursor(JSON.stringify({ v: 2, i: 0, u: 0, id: "" })),
    ).toBeNull();
    expect(parseSyncCursor(JSON.stringify({ v: 2, i: 0, u: 0 }))).toBeNull();
  });

  it("preserves optional scope field s on round-trip", () => {
    const cursor: SyncCursorV2 = {
      v: 2,
      i: 1,
      u: 99,
      id: "row",
      s: "ledgers",
    };
    expect(parseSyncCursor(serializeSyncCursor(cursor))).toEqual(cursor);
  });

  it("extracts correct sort_key for each table", () => {
    expect(
      getSortKeyForTable("transactions", { id: "tx_1", amount: 100 }),
    ).toBe("tx_1");
    expect(
      getSortKeyForTable("ledgerMembers", {
        ledger_id: "led_1",
        user_id: "usr_2",
        role: "editor",
      }),
    ).toBe("led_1:usr_2");
    expect(
      getSortKeyForTable("portfolioMembers", {
        book_id: "book_1",
        user_id: "usr_3",
        role: "viewer",
      }),
    ).toBe("book_1:usr_3");
  });
});
