/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  syncBatchMixed,
  syncRowBadUpdatedAt,
  syncRowEmptyId,
  syncRowMissingId,
  syncRowValid,
  syncRowValidBoolDeleted,
} from "../../../src/shared/validation/fixtures/syncChangeRow";
import { safeParseSchema } from "./parse";
import {
  filterValidChangeRows,
  SyncChangeRowBaseSchema,
} from "./syncChangeRow";

describe("SyncChangeRowBaseSchema", () => {
  it("accepts valid rows", () => {
    expect(safeParseSchema(SyncChangeRowBaseSchema, syncRowValid).ok).toBe(
      true,
    );
    expect(
      safeParseSchema(SyncChangeRowBaseSchema, syncRowValidBoolDeleted).ok,
    ).toBe(true);
  });

  it("rejects missing/empty id and bad updated_at", () => {
    expect(safeParseSchema(SyncChangeRowBaseSchema, syncRowMissingId).ok).toBe(
      false,
    );
    expect(safeParseSchema(SyncChangeRowBaseSchema, syncRowEmptyId).ok).toBe(
      false,
    );
    expect(
      safeParseSchema(SyncChangeRowBaseSchema, syncRowBadUpdatedAt).ok,
    ).toBe(false);
  });
});

describe("filterValidChangeRows", () => {
  it("keeps good rows and skips bad ones in a mixed batch", () => {
    const { kept, skipped } = filterValidChangeRows(syncBatchMixed);
    expect(skipped).toBe(2);
    expect(kept).toHaveLength(2);
    expect(kept.map((r) => (r as { id: string }).id)).toEqual([
      "row-1",
      "row-2",
    ]);
  });

  it("returns empty kept when input is not an array", () => {
    expect(filterValidChangeRows(null)).toEqual({ kept: [], skipped: 0 });
    expect(filterValidChangeRows({ id: "x" })).toEqual({
      kept: [],
      skipped: 0,
    });
  });
});
