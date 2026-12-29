import { describe, expect, it } from "vitest";
import { syncBatchMixed } from "@/shared/validation/fixtures/syncChangeRow";
import { filterValidChangeRows } from "./syncChangeRow";

describe("frontend filterValidChangeRows", () => {
  it("skips invalid rows in mixed batch", () => {
    const { kept, skipped } = filterValidChangeRows(syncBatchMixed);
    expect(skipped).toBe(2);
    expect(kept).toHaveLength(2);
  });
});
