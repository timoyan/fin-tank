import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearStaleAssetRecoverAttempt,
  hasAttemptedStaleAssetRecover,
  markStaleAssetRecoverAttempted,
} from "@/shared/lib/pwa/staleAssetRecovery";

describe("staleAssetRecovery session flag", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("tracks recover attempt in sessionStorage", () => {
    expect(hasAttemptedStaleAssetRecover()).toBe(false);
    markStaleAssetRecoverAttempted();
    expect(hasAttemptedStaleAssetRecover()).toBe(true);
    clearStaleAssetRecoverAttempt();
    expect(hasAttemptedStaleAssetRecover()).toBe(false);
  });
});
