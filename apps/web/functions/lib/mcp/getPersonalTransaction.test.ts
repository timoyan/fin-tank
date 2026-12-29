/** @vitest-environment node */
import { describe, expect, it, vi } from "vitest";
import { getPersonalTransaction } from "./transactionsList";

function mockDb(row: Record<string, unknown> | null): D1Database {
  return {
    prepare: () => ({
      bind: () => ({
        first: vi.fn(async () => row),
      }),
    }),
  } as unknown as D1Database;
}

describe("getPersonalTransaction", () => {
  it("treats blank id as not found", async () => {
    const r = await getPersonalTransaction(mockDb(null), "u1", "  ");
    expect(r).toEqual({ ok: false, message: "transaction not found" });
  });

  it("returns not found when row missing", async () => {
    const r = await getPersonalTransaction(mockDb(null), "u1", "tx-missing");
    expect(r).toEqual({ ok: false, message: "transaction not found" });
  });

  it("maps found row", async () => {
    const r = await getPersonalTransaction(
      mockDb({
        id: "tx-1",
        date: "2026-11-26",
        amount: -88,
        currency: "TWD",
        exchange_rate: 1,
        category_id: "c1",
        category_name: "午餐",
        source_funding_id: "cash",
        dest_funding_id: null,
        description: "note",
        kind: "cash",
        updated_at: 1,
        position_id: null,
        quantity: null,
        is_deleted: 0,
      }),
      "u1",
      "tx-1",
    );
    expect(r).toEqual({
      ok: true,
      item: {
        id: "tx-1",
        date: "2026-11-26",
        amount: -88,
        currency: "TWD",
        exchange_rate: 1,
        category_id: "c1",
        category_name: "午餐",
        source_funding_id: "cash",
        dest_funding_id: null,
        description: "note",
        kind: "cash",
        updated_at: 1,
        position_id: null,
        quantity: null,
        is_deleted: 0,
      },
    });
  });
});
