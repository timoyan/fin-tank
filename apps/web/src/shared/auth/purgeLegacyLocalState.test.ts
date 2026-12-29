import { beforeEach, describe, expect, it } from "vitest";
import {
  LEGACY_PURGE_FLAG,
  LEGACY_STORAGE_KEY,
  purgeLegacyLocalState,
  storageKeyForUser,
} from "@/shared/auth/purgeLegacyLocalState";

describe("purgeLegacyLocalState", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("removes legacy fin_tank_state once", () => {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify({ state: {} }));
    localStorage.setItem(storageKeyForUser("user_a"), "{}");
    purgeLegacyLocalState();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(storageKeyForUser("user_a"))).toBe("{}");
    expect(localStorage.getItem(LEGACY_PURGE_FLAG)).toBe("1");

    localStorage.setItem(LEGACY_STORAGE_KEY, "again");
    purgeLegacyLocalState();
    // flag set → does not purge again (idempotent skip)
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBe("again");
  });
});
