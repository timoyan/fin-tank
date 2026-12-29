import { describe, expect, it } from "vitest";
import {
  buildSyncMutationInput,
  mergePendingSyncInput,
  resolveSkipPull,
  resolveSyncScope,
} from "@/app/clientSyncRhythmHelpers";

describe("clientSyncRhythmHelpers", () => {
  it("resolveSyncScope defaults and unwraps", () => {
    expect(resolveSyncScope(undefined)).toBe("all");
    expect(resolveSyncScope("personal")).toBe("personal");
    expect(resolveSyncScope({ scope: "ledgers" })).toBe("ledgers");
    expect(resolveSyncScope({})).toBe("all");
  });

  it("resolveSkipPull ignores skip when pullSince is set", () => {
    expect(resolveSkipPull("all")).toBe(false);
    expect(resolveSkipPull({ skipPull: true })).toBe(true);
    expect(resolveSkipPull({ skipPull: true, pullSince: 0 })).toBe(false);
  });

  it("mergePendingSyncInput widens personal+ledgers to all", () => {
    expect(mergePendingSyncInput("personal", "ledgers")).toBe("all");
  });

  it("mergePendingSyncInput prefers heal pullSince 0 over skip", () => {
    expect(
      mergePendingSyncInput(
        { scope: "all", skipPull: true },
        { scope: "ledgers", pullSince: 0 },
      ),
    ).toEqual({ scope: "all", pullSince: 0 });
  });

  it("buildSyncMutationInput packs skip only without pullSince", () => {
    expect(buildSyncMutationInput("all", { skipPull: true })).toEqual({
      scope: "all",
      skipPull: true,
    });
    expect(
      buildSyncMutationInput("ledgers", { pullSince: 0, skipPull: true }),
    ).toEqual({ scope: "ledgers", pullSince: 0 });
  });
});
