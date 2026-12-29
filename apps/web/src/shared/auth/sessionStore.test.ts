import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEGACY_PURGE_FLAG,
  PENDING_STORAGE_KEY,
  storageKeyForUser,
} from "@/shared/auth/purgeLegacyLocalState";
import {
  bindStoreToUser,
  resetFinanceStoreForLogout,
} from "@/shared/auth/sessionStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";

describe("sessionStore", () => {
  beforeEach(() => {
    localStorage.clear();
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "t1",
          name: "暫存",
          kind: "cash",
          bank_id: null,
          balance: 0,
          currency: "TWD",
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "tx1",
          date: "2026-01-01",
          category_id: "c1",
          amount: 1,
          source_funding_id: "t1",
          dest_funding_id: null,
          description: "x",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      rates: { ...DEFAULT_STATE.rates, updated_at: Date.now() },
      tankTypes: DEFAULT_STATE.tankTypes.map((d) => ({ ...d })),
    });
  });

  it("bindStoreToUser sets persist name and rehydrates", async () => {
    const setOptions = vi.spyOn(useFinanceStore.persist, "setOptions");
    const rehydrate = vi
      .spyOn(useFinanceStore.persist, "rehydrate")
      .mockResolvedValue(undefined as never);

    await bindStoreToUser("user_abc");

    expect(setOptions).toHaveBeenCalledWith({
      name: storageKeyForUser("user_abc"),
    });
    expect(rehydrate).toHaveBeenCalled();
    setOptions.mockRestore();
    rehydrate.mockRestore();
  });

  it("resetFinanceStoreForLogout clears user cache, sets PENDING key, resets DEFAULT_STATE", () => {
    const key = storageKeyForUser("user_abc");
    localStorage.setItem(
      key,
      JSON.stringify({ state: { tanks: [], fundingLocations: [] } }),
    );
    const setOptions = vi.spyOn(useFinanceStore.persist, "setOptions");

    resetFinanceStoreForLogout("user_abc");

    expect(localStorage.getItem(key)).toBeNull();
    expect(setOptions).toHaveBeenCalledWith({ name: PENDING_STORAGE_KEY });
    const state = useFinanceStore.getState();
    expect(state.fundingLocations).toEqual([]);
    expect("tanks" in state).toBe(false);
    expect(state.transactions).toEqual([]);
    expect(state.ledgers).toEqual([]);
    expect(state.positions).toEqual([]);
    setOptions.mockRestore();
  });

  it("resetFinanceStoreForLogout does not remove other user keys or UI/legacy flags", () => {
    const current = storageKeyForUser("user_abc");
    const other = storageKeyForUser("user_other");
    localStorage.setItem(current, JSON.stringify({ state: {} }));
    localStorage.setItem(other, "keep-other");
    localStorage.setItem("fin_tank_amounts_visible", "1");
    localStorage.setItem(LEGACY_PURGE_FLAG, "1");

    resetFinanceStoreForLogout("user_abc");

    expect(localStorage.getItem(current)).toBeNull();
    expect(localStorage.getItem(other)).toBe("keep-other");
    expect(localStorage.getItem("fin_tank_amounts_visible")).toBe("1");
    expect(localStorage.getItem(LEGACY_PURGE_FLAG)).toBe("1");
  });
});
