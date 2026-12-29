import { describe, expect, it } from "vitest";
import {
  FORCE_RESYNC_COOLDOWN_MS,
  forceResyncCooldownStorageKey,
  formatForceResyncCooldownHint,
  getForceResyncRemainingMs,
  recordForceResyncSuccess,
} from "./forceResyncCooldown";

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => {
      const v = map.get(k);
      return v === undefined ? null : v;
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe("forceResyncCooldown", () => {
  it("exports 10 minute cooldown", () => {
    expect(FORCE_RESYNC_COOLDOWN_MS).toBe(600_000);
  });

  it("key includes userId", () => {
    expect(forceResyncCooldownStorageKey("u1")).toBe(
      "fin_tank_force_resync_at:u1",
    );
  });

  it("remaining is 0 with no record", () => {
    const storage = memoryStorage();
    expect(getForceResyncRemainingMs("u1", 1_000_000, storage)).toBe(0);
  });

  it("remaining > 0 within 10 minutes after success", () => {
    const storage = memoryStorage();
    const t0 = 1_000_000;
    recordForceResyncSuccess("u1", t0, storage);
    expect(getForceResyncRemainingMs("u1", t0 + 60_000, storage)).toBe(
      FORCE_RESYNC_COOLDOWN_MS - 60_000,
    );
  });

  it("remaining is 0 after full cooldown", () => {
    const storage = memoryStorage();
    const t0 = 1_000_000;
    recordForceResyncSuccess("u1", t0, storage);
    expect(
      getForceResyncRemainingMs("u1", t0 + FORCE_RESYNC_COOLDOWN_MS, storage),
    ).toBe(0);
  });

  it("format hint for minutes and seconds", () => {
    expect(formatForceResyncCooldownHint(90_000)).toMatch(/分鐘/);
    expect(formatForceResyncCooldownHint(45_000)).toMatch(/秒/);
    expect(formatForceResyncCooldownHint(0)).toBe("");
  });
});
