import { describe, expect, it } from "vitest";
import {
  resolveRow,
  softDeleteRow,
  withFundingRow,
} from "@/shared/model/finance/financeActions/seedRow";
import type { FundingLocation } from "@/shared/model/finance/types";

type Row = { id: string; updated_at: number; is_deleted: number; name: string };

describe("softDeleteRow", () => {
  it("soft-deletes an existing store row", () => {
    const list: Row[] = [{ id: "a", updated_at: 1, is_deleted: 0, name: "A" }];
    const out = softDeleteRow(list, "a", null, 99);
    expect(out?.prev.name).toBe("A");
    expect(out?.next[0]).toEqual({
      id: "a",
      updated_at: 99,
      is_deleted: 1,
      name: "A",
    });
  });

  it("seeds from RQ when store misses", () => {
    const seed: Row = { id: "b", updated_at: 1, is_deleted: 0, name: "B" };
    expect(softDeleteRow([], "b", null, 99)).toBeNull();
    const out = softDeleteRow([], "b", seed, 99);
    expect(out?.next).toHaveLength(1);
    expect(out?.next[0].is_deleted).toBe(1);
  });

  it("no-ops when already deleted", () => {
    const list: Row[] = [{ id: "a", updated_at: 1, is_deleted: 1, name: "A" }];
    expect(softDeleteRow(list, "a", null, 99)).toBeNull();
  });
});

describe("resolveRow / withFundingRow", () => {
  it("prefers store then seed", () => {
    const list = [{ id: "f1", is_deleted: 0 as const }];
    expect(resolveRow(list, "f1")?.id).toBe("f1");
    expect(resolveRow([], "f2", { id: "f2", is_deleted: 0 })?.id).toBe("f2");
    expect(resolveRow([], "f3")).toBeUndefined();
  });

  it("injects missing funding once", () => {
    const funding = { id: "f1" } as FundingLocation;
    const once = withFundingRow([], funding);
    expect(once).toHaveLength(1);
    expect(withFundingRow(once, funding)).toHaveLength(1);
  });
});
