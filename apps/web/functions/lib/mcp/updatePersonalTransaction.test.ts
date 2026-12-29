/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  hasUpdatePatch,
  updatePersonalTransaction,
} from "./updatePersonalTransaction";

describe("hasUpdatePatch", () => {
  it("false when only transaction_id", () => {
    expect(hasUpdatePatch({ transaction_id: "a" })).toBe(false);
  });

  it("true when a patch field is present", () => {
    expect(hasUpdatePatch({ transaction_id: "a", description: "x" })).toBe(
      true,
    );
  });
});

describe("updatePersonalTransaction guards", () => {
  const db = {
    prepare: () => ({ bind: () => ({ first: async () => null }) }),
  } as unknown as D1Database;

  it("rejects empty patch", async () => {
    const r = await updatePersonalTransaction(db, "u1", {
      transaction_id: "tx-1",
    });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("expected error");
    expect(r.message).toContain("至少");
  });

  it("not found when row missing", async () => {
    const r = await updatePersonalTransaction(db, "u1", {
      transaction_id: "tx-miss",
      amount: 10,
    });
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("expected error");
    expect(r.message).toBe("transaction not found");
  });

  const dbWithRow = (row: Record<string, unknown>) =>
    ({
      prepare: () => ({ bind: () => ({ first: async () => row }) }),
    }) as unknown as D1Database;

  const cashRow = {
    id: "tx-1",
    date: "2026-11-01",
    amount: -10,
    currency: "TWD",
    exchange_rate: 1,
    category_id: "food",
    source_funding_id: "cash",
    dest_funding_id: null,
    description: null,
    kind: "cash",
    position_id: null,
    quantity: null,
    is_deleted: 0,
  };

  it.each([
    ["non-cash kind", { kind: "buy" }],
    ["position_id set", { position_id: "pos-1" }],
  ])("not found when row is %s", async (_label, over) => {
    const r = await updatePersonalTransaction(
      dbWithRow({ ...cashRow, ...over }),
      "u1",
      { transaction_id: "tx-1", amount: 10 },
    );
    expect(r.ok).toBe(false);
    if (r.ok) throw new Error("expected error");
    expect(r.message).toBe("transaction not found");
  });
});
