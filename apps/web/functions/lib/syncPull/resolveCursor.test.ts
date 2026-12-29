import { describe, expect, it } from "vitest";
import { resolveSyncCursorForRequest } from "./resolveCursor";

describe("resolveSyncCursorForRequest", () => {
  const base = { v: 2 as const, i: 2, u: 1, id: "x" };

  it("keeps cursor when scope matches and index in range", () => {
    expect(
      resolveSyncCursorForRequest({ ...base, s: "ledgers" }, "ledgers", 10),
    ).toEqual({ ...base, s: "ledgers" });
  });

  it("drops cursor when scope mismatches", () => {
    expect(
      resolveSyncCursorForRequest({ ...base, s: "personal" }, "ledgers", 10),
    ).toBeNull();
  });

  it("drops cursor when table index is past query list", () => {
    expect(resolveSyncCursorForRequest(base, "ledgers", 2)).toBeNull();
  });

  it("keeps legacy cursor without s when index in range", () => {
    expect(resolveSyncCursorForRequest(base, "all", 5)).toEqual(base);
  });
});
