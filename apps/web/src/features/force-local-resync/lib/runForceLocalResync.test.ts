import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import {
  FORCE_RESYNC_COOLDOWN_MS,
  recordForceResyncSuccess,
} from "./forceResyncCooldown";
import { runForceLocalResync } from "./runForceLocalResync";

const runSync = vi.fn();
const logout = vi.fn();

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

describe("runForceLocalResync", () => {
  beforeEach(() => {
    runSync.mockReset();
    logout.mockReset();
    runSync.mockResolvedValue(1000);
    useFinanceStore.getState().importState({
      ...structuredClone(DEFAULT_STATE),
      transactions: [
        {
          id: "tx1",
          date: "2026-09-01",
          amount: 1,
          currency: "TWD",
          category_id: "c1",
          note: "stale",
          updated_at: 1,
          is_deleted: 0,
        } as never,
      ],
      last_sync_time: 999,
      sync_cursor: "cursor",
    });
  });

  it("rejects offline without clearing or syncing", async () => {
    const storage = memoryStorage();
    const before = useFinanceStore.getState().transactions.length;
    const res = await runForceLocalResync({
      userId: "u1",
      online: false,
      runSync,
      storage,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, reason: "offline" }),
    );
    expect(useFinanceStore.getState().transactions.length).toBe(before);
    expect(runSync).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it("rejects cooldown without clearing or syncing", async () => {
    const storage = memoryStorage();
    const t0 = 1_000_000;
    recordForceResyncSuccess("u1", t0, storage);
    const before = useFinanceStore.getState().transactions.length;
    const res = await runForceLocalResync({
      userId: "u1",
      now: t0 + 1000,
      online: true,
      runSync,
      storage,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("cooldown");
      expect(res.remainingMs).toBeGreaterThan(0);
    }
    expect(useFinanceStore.getState().transactions.length).toBe(before);
    expect(runSync).not.toHaveBeenCalled();
  });

  it("clears local then pullSince=0 all and records cooldown on success", async () => {
    const storage = memoryStorage();
    const t0 = 2_000_000;
    const res = await runForceLocalResync({
      userId: "u1",
      now: t0,
      online: true,
      runSync,
      storage,
    });
    expect(res).toEqual({ ok: true });
    expect(useFinanceStore.getState().transactions).toEqual([]);
    expect(useFinanceStore.getState().last_sync_time).toBe(0);
    expect(useFinanceStore.getState().sync_cursor).toBeNull();
    expect(runSync).toHaveBeenCalledWith({
      scope: "all",
      userId: "u1",
      pullSince: 0,
      skipPush: true,
    });
    expect(storage.getItem("fin_tank_force_resync_at:u1")).toBe(String(t0));
    expect(logout).not.toHaveBeenCalled();
  });

  it("does not record cooldown when sync fails", async () => {
    const storage = memoryStorage();
    runSync.mockRejectedValueOnce(new Error("network"));
    const res = await runForceLocalResync({
      userId: "u1",
      now: 3_000_000,
      online: true,
      runSync,
      storage,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("sync_failed");
    expect(storage.getItem("fin_tank_force_resync_at:u1")).toBeNull();
    expect(logout).not.toHaveBeenCalled();
    // may already be cleared
    expect(useFinanceStore.getState().transactions).toEqual([]);
  });

  it("allows retry after failed sync (no cooldown)", async () => {
    const storage = memoryStorage();
    runSync.mockRejectedValueOnce(new Error("fail"));
    await runForceLocalResync({
      userId: "u1",
      now: 4_000_000,
      online: true,
      runSync,
      storage,
    });
    runSync.mockResolvedValueOnce(1);
    const res = await runForceLocalResync({
      userId: "u1",
      now: 4_000_001,
      online: true,
      runSync,
      storage,
    });
    expect(res).toEqual({ ok: true });
    expect(storage.getItem("fin_tank_force_resync_at:u1")).toBe("4000001");
  });

  it("cooldown blocks immediately after success", async () => {
    const storage = memoryStorage();
    const t0 = 5_000_000;
    await runForceLocalResync({
      userId: "u1",
      now: t0,
      online: true,
      runSync,
      storage,
    });
    runSync.mockClear();
    const again = await runForceLocalResync({
      userId: "u1",
      now: t0 + 1,
      online: true,
      runSync,
      storage,
    });
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.reason).toBe("cooldown");
      expect(again.remainingMs).toBe(FORCE_RESYNC_COOLDOWN_MS - 1);
    }
    expect(runSync).not.toHaveBeenCalled();
  });
});
